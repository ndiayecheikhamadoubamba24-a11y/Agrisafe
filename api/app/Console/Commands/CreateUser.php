<?php

namespace App\Console\Commands;

use App\Domain\Privacy\Phone;
use App\Models\User;
use Illuminate\Console\Command;

class CreateUser extends Command
{
    protected $signature = 'agrisafe:user {phone} {role} {--name=}';

    protected $description = 'Crée un compte ou change son rôle (sert à créer le premier administrateur)';

    public function handle(): int
    {
        $phone = Phone::normalize($this->argument('phone'));
        if (! $phone || ! in_array($this->argument('role'), User::ROLES, true)) {
            $this->error('Numéro ou rôle invalide. Rôles : '.implode(', ', User::ROLES));

            return self::FAILURE;
        }
        $user = User::where('phone_hash', Phone::hash($phone))->first() ?? new User;
        $user->setPhoneNumber($phone);
        $user->role = $this->argument('role');
        $user->name = $this->option('name') ?? $user->name;
        $user->save();
        $this->info("Compte $user->id : $user->role");

        return self::SUCCESS;
    }
}
