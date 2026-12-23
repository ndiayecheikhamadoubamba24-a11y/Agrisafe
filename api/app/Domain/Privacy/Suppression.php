<?php

namespace App\Domain\Privacy;

/**
 * Règle d'anonymisation du tableau de bord (cahier technique, section 11).
 * Un chiffre n'est montré que s'il concerne au moins N personnes différentes. C'est plus strict que
 * « 5 déclarations », car cinq déclarations peuvent venir d'une seule personne.
 */
final class Suppression
{
    public function __construct(private readonly int $minimum) {}

    public function visible(int $people): bool
    {
        return $people >= $this->minimum;
    }

    /**
     * Masque les petites catégories d'une répartition. Si une seule est masquée, on masque aussi la plus
     * petite des autres, sinon une soustraction depuis le total la révélerait.
     *
     * @param  array<string, array{count: int|float, people: int}>  $buckets
     * @return array<string, int|float|null> null = données insuffisantes
     */
    public function buckets(array $buckets): array
    {
        $hidden = [];
        foreach ($buckets as $key => $bucket) {
            if ($bucket['people'] > 0 && ! $this->visible($bucket['people'])) {
                $hidden[$key] = true;
            }
        }
        if (count($hidden) === 1) {
            $rest = array_filter(array_diff_key($buckets, $hidden), fn ($b) => $b['people'] > 0);
            if ($rest) {
                uasort($rest, fn ($a, $b) => $a['people'] <=> $b['people']);
                $hidden[array_key_first($rest)] = true;
            }
        }
        $out = [];
        foreach ($buckets as $key => $bucket) {
            $out[$key] = isset($hidden[$key]) ? null : $bucket['count'];
        }

        return $out;
    }
}
