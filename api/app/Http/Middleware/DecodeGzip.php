<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Lots compressés par le téléphone. La taille décompressée est limitée (bombe de décompression). */
class DecodeGzip
{
    private const MAX_BYTES = 2_000_000;

    public function handle(Request $request, Closure $next): Response
    {
        if (strtolower((string) $request->header('Content-Encoding')) === 'gzip') {
            $body = @gzdecode($request->getContent(), self::MAX_BYTES);
            $json = $body === false ? null : json_decode($body, true);
            abort_unless(is_array($json), 400, 'Lot compressé illisible.');
            $request->headers->remove('Content-Encoding');
            $request->json()->replace($json);
        }

        return $next($request);
    }
}
