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
        return __("alerts.$alert->level.body");
    }

    public static function sms(Alert $alert): string
    {
        return __("alerts.$alert->level.sms");
    }
}
