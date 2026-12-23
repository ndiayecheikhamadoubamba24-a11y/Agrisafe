<?php

namespace App\Console\Commands;

use App\Domain\Auth\OtpService;
use App\Domain\Privacy\Phone;
use Illuminate\Console\Command;

class IssueCode extends Command
{
    protected $signature = 'agrisafe:code {phone}';

    protected $description = 'Affiche un code de connexion à usage unique (dépannage sans passerelle SMS)';

    public function handle(OtpService $otp): int
    {
        if (! $phone = Phone::normalize($this->argument('phone'))) {
            $this->error('Numéro invalide.');

            return self::FAILURE;
        }
        $this->info('Code : '.$otp->issue($phone));

        return self::SUCCESS;
    }
}
