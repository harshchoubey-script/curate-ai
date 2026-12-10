<?php

use App\Http\Controllers\ShopInventorySyncController;
use Illuminate\Support\Facades\Route;

Route::prefix('shops/{shop}/pos')->middleware('throttle:60,1')->scopeBindings()->group(function (): void {
    Route::post('/sync', [ShopInventorySyncController::class, 'posSyncApi'])->name('api.shops.pos.sync');
    Route::post('/billed', [ShopInventorySyncController::class, 'posBilledApi'])->name('api.shops.pos.billed');
});
