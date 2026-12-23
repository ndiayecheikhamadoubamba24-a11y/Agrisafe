<?php

return [
    'otp' => ['ttl' => (int) env('OTP_TTL_SECONDS', 300), 'max_attempts' => (int) env('OTP_MAX_ATTEMPTS', 5)],
    'sms' => [
        'provider' => env('SMS_PROVIDER', 'log'), 'url' => env('SMS_API_URL'),
        'key' => env('SMS_API_KEY'), 'sender' => env('SMS_SENDER', 'AgriSafe'),
    ],
    'expo_token' => env('EXPO_PUSH_TOKEN'),
    'weather_url' => env('WEATHER_URL', 'https://api.open-meteo.com/v1/forecast'),
    'min_cell_count' => max(5, (int) env('DASHBOARD_MIN_CELL_COUNT', 5)),
    'grid_degrees' => 0.05, // environ 5,5 km
    // Délai de réentrée appliqué si l'étiquette n'est pas lisible. Hypothèse prudente, à valider.
    'default_reentry_hours' => (int) env('DEFAULT_REENTRY_HOURS', 48),
    // Codes de culture ; les libellés sont dans les fichiers de traduction des applications.
    'crops' => ['rice', 'maize', 'millet', 'sorghum', 'groundnut', 'cotton', 'cashew', 'banana', 'vegetables', 'other'],
    'audio_disk' => env('STORAGE_DISK', 'local'),
];
