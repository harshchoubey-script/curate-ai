<?php

use App\Http\Controllers\ShopCircleController;
use App\Http\Controllers\ShopController;
use App\Http\Controllers\ShopEnquiryController;
use App\Http\Controllers\ShopFloorController;
use App\Http\Controllers\ShopInventorySyncController;
use App\Http\Controllers\ShopProductController;
use App\Http\Controllers\StorefrontController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth')->prefix('shops')->name('shops.')->scopeBindings()->group(function (): void {
    Route::get('/', [ShopController::class, 'index'])->name('index');
    Route::post('/', [ShopController::class, 'store'])->name('store');
    Route::get('/{shop}', [ShopController::class, 'show'])->name('show');
    Route::get('/{shop}/owner', [ShopController::class, 'ownerDashboard'])->name('owner');
    Route::get('/{shop}/owner/ai-insights', [ShopController::class, 'aiInventoryInsights'])->name('owner.ai-insights');
    Route::patch('/{shop}/admin/controls', [ShopController::class, 'updateAdminControls'])->name('admin.controls');
    Route::patch('/{shop}/admin/branding', [ShopController::class, 'updateBranding'])->name('admin.branding');
    Route::post('/{shop}/admin/stock', [ShopController::class, 'quickCreateStockItem'])->name('admin.stock.store');
    Route::patch('/{shop}/admin/stock/{product}', [ShopController::class, 'updateStockItem'])->name('admin.stock.update');
    Route::patch('/{shop}/admin/payments/{confirmation}', [ShopController::class, 'verifyUpiPayment'])->whereNumber('confirmation')->withoutScopedBindings()->name('admin.payments.verify');
    Route::patch('/{shop}', [ShopController::class, 'update'])->name('update');
    Route::post('/{shop}/members', [ShopController::class, 'addMember'])->name('members.add');
    Route::delete('/{shop}/members/{member}', [ShopController::class, 'removeMember'])->whereNumber('member')->name('members.remove');
    Route::post('/{shop}/credits', [ShopController::class, 'fund'])->name('fund');
    Route::get('/{shop}/stock-search', [ShopProductController::class, 'search'])->name('search');
    Route::get('/{shop}/qr-tags', [ShopController::class, 'qrTags'])->name('qr-tags');
    Route::get('/{shop}/new-product', [ShopProductController::class, 'create'])->name('products.create');
    Route::get('/{shop}/shopify-extension', [ShopController::class, 'shopifyExtension'])->name('shopify');
    Route::post('/{shop}/products', [ShopProductController::class, 'store'])->name('products.store');
    Route::get('/{shop}/products/{product}', [ShopProductController::class, 'edit'])->name('products.edit');
    Route::patch('/{shop}/products/{product}', [ShopProductController::class, 'update'])->name('products.update');
    Route::patch('/{shop}/products/{product}/visibility', [ShopProductController::class, 'toggleVisibility'])->name('products.visibility');
    Route::delete('/{shop}/products/{product}', [ShopProductController::class, 'destroy'])->name('products.destroy');
    Route::post('/{shop}/products/{product}/approve-photo', [ShopInventorySyncController::class, 'approveFallbackPhoto'])->name('products.approve-photo');
    Route::post('/{shop}/products/bulk-photos', [ShopInventorySyncController::class, 'bulkPhotoUpload'])->name('products.bulk-photos');
    Route::post('/{shop}/pos/sync', [ShopInventorySyncController::class, 'syncFromDashboard'])->name('pos.sync');
    Route::post('/{shop}/pos/key', [ShopInventorySyncController::class, 'regeneratePosKey'])->name('pos.key');
    Route::post('/{shop}/products/{product}/outcomes', [ShopEnquiryController::class, 'record'])->name('outcomes');
    Route::patch('/{shop}/enquiries/{enquiry}', [ShopEnquiryController::class, 'update'])->name('enquiries.update');

    // Privacy-isolated Salesman Floor Desk
    Route::get('/{shop}/floor', [ShopFloorController::class, 'index'])->name('floor');
    Route::get('/{shop}/floor/lookup', [ShopFloorController::class, 'lookup'])->name('floor.lookup');
    Route::get('/{shop}/floor/visits/{visit}', [ShopFloorController::class, 'visit'])->whereNumber('visit')->name('floor.visit');
    Route::patch('/{shop}/floor/visits/{visit}/items/{item}', [ShopFloorController::class, 'updateItemStatus'])->whereNumber(['visit', 'item'])->name('floor.item');
    Route::patch('/{shop}/floor/visits/{visit}/trial-room', [ShopFloorController::class, 'updateTrialRoom'])->whereNumber('visit')->name('floor.trial-room');
    Route::post('/{shop}/floor/visits/{visit}/messages', [ShopFloorController::class, 'sendMessage'])->whereNumber('visit')->name('floor.message');
});

Route::prefix('s/{shop}')->name('storefront.')->scopeBindings()->group(function (): void {
    Route::get('/', [StorefrontController::class, 'catalogue'])->name('catalogue');
    Route::get('/lookup', [StorefrontController::class, 'lookupProduct'])->name('lookup');
    Route::post('/snap-product', [StorefrontController::class, 'snapProduct'])->middleware('throttle:20,1,shop_snap')->name('snap');
    Route::post('/smart-try-on', [StorefrontController::class, 'smartTryOn'])->middleware('throttle:15,1,shop_smart_tryon')->name('smart-try-on');
    Route::post('/pairing-suggestions', [StorefrontController::class, 'pairingSuggestions'])->middleware('throttle:30,1,shop_pairing')->name('pairing');
    Route::post('/confirm-purchase', [StorefrontController::class, 'confirmPurchase'])->middleware('throttle:20,1,shop_confirm_buy')->name('confirm-purchase');
    Route::post('/otp/send', [StorefrontController::class, 'sendOtp'])->middleware('throttle:10,1,shop_otp_send')->name('otp.send');
    Route::post('/otp/verify', [StorefrontController::class, 'verifyOtp'])->middleware('throttle:12,1,shop_otp_verify')->name('otp.verify');
    Route::patch('/preferences', [StorefrontController::class, 'updatePreferences'])->name('preferences');
    Route::post('/p/{product}/toggle', [StorefrontController::class, 'toggleItem'])->name('item.toggle');
    Route::get('/chat', [StorefrontController::class, 'chat'])->name('chat');
    Route::post('/chat', [StorefrontController::class, 'sendChat'])->middleware('throttle:30,1,shop_chat')->name('chat.send');
    Route::get('/selfie', [StorefrontController::class, 'selfie'])->name('selfie');
    Route::get('/circle', [ShopCircleController::class, 'index'])->name('circle.index');
    Route::post('/circle/rooms', [ShopCircleController::class, 'createRoom'])->name('circle.rooms.create');
    Route::post('/circle/rooms/{room:public_id}/messages', [ShopCircleController::class, 'sendMessage'])->middleware('throttle:30,1,circle_msg')->name('circle.messages.store');
    Route::post('/circle/rooms/{room:public_id}/compare', [ShopCircleController::class, 'compare'])->middleware('throttle:20,1,circle_cmp')->name('circle.compare');
    Route::post('/circle/messages/{message}/react', [ShopCircleController::class, 'react'])->withoutScopedBindings()->middleware('throttle:60,1,circle_react')->name('circle.messages.react');
    Route::post('/circle/messages/{message}/vote-option', [ShopCircleController::class, 'voteComparison'])->withoutScopedBindings()->middleware('throttle:60,1,circle_vote')->name('circle.messages.vote');
    Route::get('/circle/audio/{message}', [ShopCircleController::class, 'audio'])->withoutScopedBindings()->name('circle.audio');
    Route::post('/circle/summarize', [ShopCircleController::class, 'summarize'])->middleware('throttle:20,1,circle_summarize')->name('circle.summarize');
    Route::get('/p/{product}', [StorefrontController::class, 'product'])->name('product');
    Route::get('/p/{product}/photo', [StorefrontController::class, 'photo'])->name('photo');
    Route::post('/p/{product}/try-on', [StorefrontController::class, 'tryOn'])->middleware('throttle:15,1,shop_tryon')->name('try-on');
    Route::post('/p/{product}/whatsapp', [StorefrontController::class, 'whatsapp'])->middleware('throttle:30,1,shop_whatsapp')->name('whatsapp');
    Route::post('/p/{product}/hold', [StorefrontController::class, 'hold'])->middleware('throttle:10,1,shop_hold')->name('hold');
});

Route::get('/showroom-previews/{preview}', [StorefrontController::class, 'status'])->name('storefront.preview');
Route::get('/showroom-previews/{preview}/image', [StorefrontController::class, 'image'])->name('storefront.preview.image');
Route::post('/showroom-previews/{preview}/share', [StorefrontController::class, 'share'])->name('storefront.preview.share');
Route::get('/shared-preview/{preview}', [StorefrontController::class, 'sharedImage'])->middleware('signed')->name('storefront.shared');

// Zero-install Customer Family / 1-on-1 Circle Guest Chat
Route::get('/circle/{token}', [ShopCircleController::class, 'guestShow'])->name('storefront.circle.guest');
Route::get('/circle/{token}/poll', [ShopCircleController::class, 'guestPoll'])->name('storefront.circle.guest.poll');
Route::post('/circle/{token}/messages', [ShopCircleController::class, 'guestSendMessage'])->middleware('throttle:30,1,circle_guest_msg')->name('storefront.circle.guest.send');
Route::post('/circle/{token}/messages/{message}/react', [ShopCircleController::class, 'guestReact'])->middleware('throttle:60,1,circle_guest_react')->name('storefront.circle.guest.react');
Route::post('/circle/{token}/messages/{message}/vote-option', [ShopCircleController::class, 'guestVoteComparison'])->middleware('throttle:60,1,circle_guest_vote')->name('storefront.circle.guest.vote');
Route::get('/circle/{token}/audio/{message}', [ShopCircleController::class, 'guestAudio'])->name('storefront.circle.guest.audio');
Route::delete('/showroom-session', [StorefrontController::class, 'endSession'])->name('storefront.end');
