<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Schéma AgriSafe (cahier technique, section 8).
 *
 * Écarts assumés par rapport à l'extrait du cahier :
 *  - les champs de santé (symptôme, gravité, facteurs du score, type d'incident) sont en TEXT car
 *    chiffrés par l'application (section 13) ; leurs valeurs sont donc contrôlées par l'API et non par un CHECK ;
 *  - users et risk_zones sont créées ici tant que le socle GAÏA n'est pas branché.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE EXTENSION IF NOT EXISTS postgis;

        CREATE TABLE risk_zones (
            id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE, location GEOGRAPHY(Point,4326) NOT NULL,
            active BOOL NOT NULL DEFAULT true, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ);

        CREATE TABLE cooperatives (
            id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE,
            zone_id BIGINT REFERENCES risk_zones(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ);

        CREATE TABLE users (
            id BIGSERIAL PRIMARY KEY, uuid UUID UNIQUE NOT NULL,
            name TEXT, phone TEXT, phone_hash CHAR(64) UNIQUE,
            role TEXT NOT NULL DEFAULT 'worker'
                CHECK (role IN ('worker','producer','facilitator','cooperative','institution','admin')),
            lang TEXT NOT NULL DEFAULT 'fr' CHECK (lang IN ('fr','wo','ff','mnk')),
            crop TEXT,
            zone_id BIGINT REFERENCES risk_zones(id) ON DELETE SET NULL,
            cooperative_id BIGINT REFERENCES cooperatives(id) ON DELETE SET NULL,
            facilitator_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
            push_token TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ);
        CREATE INDEX ON users (zone_id);
        CREATE INDEX ON users (facilitator_id);

        CREATE TABLE otp_codes (
            phone_hash CHAR(64) PRIMARY KEY, code_hash TEXT NOT NULL,
            attempts SMALLINT NOT NULL DEFAULT 0, expires_at TIMESTAMPTZ NOT NULL);

        CREATE TABLE consents (
            id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            purpose TEXT NOT NULL CHECK (purpose IN ('collecte','sante','partage')),
            granted BOOL NOT NULL, version TEXT NOT NULL,
            recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
            granted_at TIMESTAMPTZ NOT NULL);
        CREATE INDEX ON consents (user_id, purpose, id DESC);
        -- Le dernier choix enregistré pour chaque finalité fait foi ; l'historique est conservé.
        CREATE VIEW current_consents AS
            SELECT DISTINCT ON (user_id, purpose) user_id, purpose, granted, version, granted_at
            FROM consents ORDER BY user_id, purpose, id DESC;

        CREATE TABLE pesticide_products (
            id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, active_substance TEXT,
            who_class TEXT NOT NULL DEFAULT 'unknown' CHECK (who_class IN ('Ia','Ib','II','III','U','unknown')),
            reentry_hours INT CHECK (reentry_hours >= 0), notes TEXT, active BOOL NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ);

        CREATE TABLE exposure_reports (
            id BIGSERIAL PRIMARY KEY, client_uuid UUID UNIQUE NOT NULL,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
            work_date DATE NOT NULL, sun_hours NUMERIC(3,1) NOT NULL, peak_sun_hours NUMERIC(3,1) NOT NULL,
            location GEOGRAPHY(Point,4326), client_ts TIMESTAMPTZ NOT NULL,
            received_at TIMESTAMPTZ NOT NULL DEFAULT now(), clock_skew BOOL NOT NULL DEFAULT false);
        CREATE INDEX ON exposure_reports (work_date, user_id);

        CREATE TABLE report_pesticide_uses (
            id BIGSERIAL PRIMARY KEY, report_id BIGINT NOT NULL REFERENCES exposure_reports(id) ON DELETE CASCADE,
            product_id BIGINT REFERENCES pesticide_products(id),
            epi_gloves BOOL NOT NULL, epi_mask BOOL NOT NULL, epi_long_clothes BOOL NOT NULL, epi_boots BOOL NOT NULL,
            reentry_respected BOOL);
        CREATE INDEX ON report_pesticide_uses (report_id);

        CREATE TABLE symptom_reports (
            id BIGSERIAL PRIMARY KEY, client_uuid UUID UNIQUE NOT NULL,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
            symptom TEXT NOT NULL, severity TEXT NOT NULL, reported_at TIMESTAMPTZ NOT NULL,
            received_at TIMESTAMPTZ NOT NULL DEFAULT now(), clock_skew BOOL NOT NULL DEFAULT false);
        CREATE INDEX ON symptom_reports (user_id, reported_at);

        CREATE TABLE treatments (
            id BIGSERIAL PRIMARY KEY, client_uuid UUID UNIQUE NOT NULL,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            product_id BIGINT REFERENCES pesticide_products(id),
            field_name TEXT, treated_at TIMESTAMPTZ NOT NULL, reentry_hours INT NOT NULL,
            reentry_until TIMESTAMPTZ NOT NULL, received_at TIMESTAMPTZ NOT NULL DEFAULT now());

        CREATE TABLE incidents (
            id BIGSERIAL PRIMARY KEY, client_uuid UUID UNIQUE NOT NULL,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
            type TEXT NOT NULL, description TEXT, location GEOGRAPHY(Point,4326),
            occurred_at TIMESTAMPTZ NOT NULL, received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            clock_skew BOOL NOT NULL DEFAULT false);
        CREATE INDEX ON incidents (occurred_at);

        CREATE TABLE heat_days (
            id BIGSERIAL PRIMARY KEY, zone_id BIGINT NOT NULL REFERENCES risk_zones(id) ON DELETE CASCADE,
            day DATE NOT NULL, max_heat_index NUMERIC(4,1) NOT NULL, max_temperature NUMERIC(4,1) NOT NULL,
            stale BOOL NOT NULL DEFAULT false, fetched_at TIMESTAMPTZ NOT NULL, UNIQUE (zone_id, day));

        CREATE TABLE risk_scores (
            id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            score_date DATE NOT NULL, total SMALLINT NOT NULL, level TEXT NOT NULL CHECK (level IN ('green','orange','red')),
            factors TEXT NOT NULL, version TEXT NOT NULL, computed_at TIMESTAMPTZ NOT NULL, UNIQUE (user_id, score_date));

        CREATE TABLE alerts (
            id BIGSERIAL PRIMARY KEY, zone_id BIGINT NOT NULL REFERENCES risk_zones(id) ON DELETE CASCADE,
            type TEXT NOT NULL DEFAULT 'heat', level TEXT NOT NULL CHECK (level IN ('orange','red')),
            alert_date DATE NOT NULL, heat_index NUMERIC(4,1), stale BOOL NOT NULL DEFAULT false,
            valid_from TIMESTAMPTZ NOT NULL, valid_to TIMESTAMPTZ NOT NULL, message_key TEXT NOT NULL,
            created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ, UNIQUE (zone_id, type, level, alert_date));

        CREATE TABLE alert_deliveries (
            id BIGSERIAL PRIMARY KEY, alert_id BIGINT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            channel TEXT NOT NULL CHECK (channel IN ('push','sms')),
            status TEXT NOT NULL CHECK (status IN ('pending','sent','failed','received')),
            sent_at TIMESTAMPTZ NOT NULL, UNIQUE (alert_id, user_id, channel));
        CREATE INDEX ON alert_deliveries (user_id, sent_at);

        CREATE TABLE training_modules (
            id BIGSERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, position INT NOT NULL DEFAULT 0,
            title TEXT NOT NULL, icon TEXT NOT NULL, slides JSONB NOT NULL,
            active BOOL NOT NULL DEFAULT true, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ);
        CREATE TABLE module_audios (
            id BIGSERIAL PRIMARY KEY, module_id BIGINT NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
            lang TEXT NOT NULL CHECK (lang IN ('fr','wo','ff','mnk')), path TEXT NOT NULL,
            size_bytes INT NOT NULL, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ, UNIQUE (module_id, lang));
        CREATE TABLE module_progress (
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            module_id BIGINT NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
            completed_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (user_id, module_id));

        CREATE TABLE health_facilities (
            id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT,
            zone_id BIGINT REFERENCES risk_zones(id) ON DELETE CASCADE,
            location GEOGRAPHY(Point,4326), created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ);

        CREATE TABLE score_settings (
            key TEXT PRIMARY KEY, value JSONB NOT NULL, version INT NOT NULL DEFAULT 1,
            updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL, updated_at TIMESTAMPTZ);

        CREATE TABLE access_logs (
            id BIGSERIAL PRIMARY KEY, actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
            action TEXT NOT NULL, target TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP VIEW IF EXISTS current_consents; DROP TABLE IF EXISTS access_logs, score_settings,
            health_facilities, module_progress, module_audios, training_modules, alert_deliveries, alerts, risk_scores,
            heat_days, incidents, treatments, symptom_reports, report_pesticide_uses, exposure_reports,
            pesticide_products, consents, otp_codes, users, cooperatives, risk_zones CASCADE;');
    }
};
