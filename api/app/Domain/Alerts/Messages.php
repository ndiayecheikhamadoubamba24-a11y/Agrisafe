<?php

namespace App\Domain\Alerts;

use App\Models\Alert;

/** Textes courts des alertes. Un SMS sans accent tient en un seul message de 160 caractères. */
final class Messages
{
    public static function title(Alert $alert): string
    {
        return __("alerts.$alert->level.title");
    }

    public static function body(Alert $alert): string
    {
        return self::text($alert, 'body');
    }

    public static function sms(Alert $alert): string
    {
        return self::text($alert, 'sms');
    }

    /** Avec les heures à éviter quand elles sont connues. */
    private static function text(Alert $alert, string $kind): string
    {
        return $alert->avoid_from === null
            ? __("alerts.$alert->level.$kind")
            : __("alerts.$alert->level.{$kind}_hours", ['from' => $alert->avoid_from, 'to' => $alert->avoid_to]);
    }
}
