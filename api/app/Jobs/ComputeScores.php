<?php

namespace App\Jobs;

use App\Domain\Risk\ScoreService;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class ComputeScores implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @param list<string> $dates */
    public function __construct(public int $userId, public array $dates) {}

    public function handle(ScoreService $scores): void
    {
        if ($user = User::find($this->userId)) {
            foreach ($this->dates as $date) {
                $scores->compute($user, CarbonImmutable::parse($date));
            }
        }
    }
}
