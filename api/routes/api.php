<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\MeController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::middleware('throttle:20,1')->group(function () {
        Route::post('auth/otp/request', [AuthController::class, 'request']);
        Route::post('auth/otp/verify', [AuthController::class, 'verify']);
    });

    Route::middleware(['auth:sanctum', 'throttle:120,1'])->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('me', [MeController::class, 'show']);
        Route::delete('me', [MeController::class, 'destroy']);
        Route::put('me/consents', [MeController::class, 'consents']);
        Route::put('me/push-token', [MeController::class, 'pushToken']);
        Route::post('sync/push', [MeController::class, 'push']);
        Route::get('sync/pull', [MeController::class, 'pull']);
        Route::get('score/today', [MeController::class, 'score']);
        Route::get('alerts', [MeController::class, 'alerts']);
        Route::get('training/modules', [MeController::class, 'modules']);
        Route::get('training/audio/{audio}', [MeController::class, 'audio'])->name('training.audio');
        Route::post('incidents', [MeController::class, 'incident']);

        Route::prefix('dashboard')->middleware('role:cooperative,institution,admin')->group(function () {
            foreach (['options', 'summary', 'map', 'chemicals', 'health', 'training', 'alerts', 'export'] as $page) {
                Route::get($page, [DashboardController::class, $page]);
            }
        });

        Route::prefix('admin')->middleware('role:admin')->group(function () {
            Route::get('products', [AdminController::class, 'products']);
            Route::post('products', [AdminController::class, 'saveProduct']);
            Route::put('products/{product}', [AdminController::class, 'saveProduct']);
            Route::get('modules', [AdminController::class, 'modules']);
            Route::post('modules', [AdminController::class, 'saveModule']);
            Route::put('modules/{module}', [AdminController::class, 'saveModule']);
            Route::post('modules/{module}/audio', [AdminController::class, 'uploadAudio']);
            Route::get('settings', [AdminController::class, 'settings']);
            Route::put('settings/{key}', [AdminController::class, 'saveSettings']);
            Route::post('alerts', [AdminController::class, 'createAlert']);
            Route::get('users', [AdminController::class, 'users']);
            Route::post('users', [AdminController::class, 'saveUser']);
            Route::put('users/{user}', [AdminController::class, 'saveUser']);
            Route::get('places', [AdminController::class, 'places']);
            Route::post('zones', [AdminController::class, 'createZone']);
            Route::post('cooperatives', [AdminController::class, 'createCooperative']);
        });
    });
});
