<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\GuestSessionController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\LookController;
use App\Http\Controllers\MediaController;
use App\Http\Controllers\PersonalPhotoController;
use App\Http\Controllers\PrivacySettingsController;
use App\Http\Controllers\ShareCampaignController;
use App\Http\Controllers\StudioController;
use Illuminate\Support\Facades\Route;

require __DIR__.'/shops.php';

Route::get('/', [StudioController::class, 'home'])->name('home');
Route::get('/studio', [StudioController::class, 'studio'])->name('studio.index');
Route::get('/mytray', [StudioController::class, 'myTray'])->name('mytray.index');
Route::get('/shares', [ShareCampaignController::class, 'index'])->name('shares.index');
Route::get('/settings/privacy', [PrivacySettingsController::class, 'show'])->name('privacy.show');
Route::post('/locale', [LocaleController::class, 'update'])->name('locale.update');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1')->name('login.store');
    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:6,1')->name('register.store');
});

Route::post('/logout', [AuthController::class, 'logout'])
    ->middleware('auth')
    ->name('logout');

Route::middleware('auth')->group(function () {
    Route::post('/personal-photos', [PersonalPhotoController::class, 'store'])->name('personal-photos.store');
    Route::delete('/personal-photos/{personalPhoto}', [PersonalPhotoController::class, 'destroy'])->name('personal-photos.destroy');

    Route::post('/looks', [LookController::class, 'store'])->name('looks.store');
    Route::get('/looks/{look}/status', [LookController::class, 'status'])->name('looks.status');
    Route::patch('/looks/{look}', [LookController::class, 'update'])->name('looks.update');
    Route::post('/looks/{look}/refine', [LookController::class, 'refine'])->name('looks.refine');
    Route::post('/looks/{look}/ask-stylist', [LookController::class, 'askStylist'])->name('looks.ask-stylist');
    Route::delete('/looks/{look}', [LookController::class, 'destroy'])->name('looks.destroy');

    Route::post('/shares', [ShareCampaignController::class, 'store'])->name('shares.store');
    Route::get('/shares/{campaign}', [ShareCampaignController::class, 'show'])->name('shares.show');
    Route::post('/shares/{campaign}/looks', [ShareCampaignController::class, 'addLooks'])->name('shares.looks.store');
    Route::post('/shares/{campaign}/rooms', [ShareCampaignController::class, 'createRoom'])->name('shares.rooms.store');
    Route::post('/shares/{campaign}/invitations', [ShareCampaignController::class, 'createPersonalInvite'])->name('shares.invitations.store');
    Route::post('/shares/{campaign}/regenerate-link', [ShareCampaignController::class, 'regenerateLink'])->name('shares.regenerate');
    Route::post('/shares/{campaign}/revoke', [ShareCampaignController::class, 'revoke'])->name('shares.revoke');
    Route::patch('/shares/{campaign}/participants/{participant}', [ShareCampaignController::class, 'updateParticipant'])->name('shares.participants.update');
    Route::post('/shares/{campaign}/messages', [ShareCampaignController::class, 'sendCustomerMessage'])->name('shares.messages.store');
    Route::post('/shares/{campaign}/summaries', [ShareCampaignController::class, 'generateSummary'])->name('shares.summaries.store');
    Route::patch('/shares/{campaign}/summaries/{summary}', [ShareCampaignController::class, 'updateSummary'])->name('shares.summaries.update');

    Route::patch('/settings/privacy', [PrivacySettingsController::class, 'update'])->name('privacy.update');
    Route::delete('/settings/privacy/photos', [PrivacySettingsController::class, 'purgeAllPhotos'])->name('privacy.photos.purge');
});

// Zero-install browser guest experience
Route::get('/invite/{token}', [GuestSessionController::class, 'showInvite'])->name('invite.show');
Route::post('/invite/{token}/join', [GuestSessionController::class, 'join'])->middleware('throttle:20,1')->name('invite.join');
Route::get('/g/{campaign}', [GuestSessionController::class, 'showRoom'])->name('guest.room');
Route::get('/g/{campaign}/poll', [GuestSessionController::class, 'poll'])->name('guest.poll');
Route::post('/g/{campaign}/messages', [GuestSessionController::class, 'sendMessage'])->middleware('throttle:60,1')->name('guest.messages.store');
Route::post('/g/{campaign}/messages/{message}/react', [GuestSessionController::class, 'toggleReaction'])->middleware('throttle:120,1')->name('guest.messages.react');

// Signed private media delivery
Route::middleware('signed')->group(function () {
    Route::get('/media/personal-photo/{personalPhoto}', [MediaController::class, 'personalPhoto'])->name('media.personal-photo');
    Route::get('/media/look/{look}', [MediaController::class, 'lookAsset'])->name('media.look-asset');
    Route::get('/media/message/{message}', [MediaController::class, 'messageAttachment'])->name('media.message-attachment');
});
