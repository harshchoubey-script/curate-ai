<?php

namespace App\Http\Controllers;

use App\Models\Shop;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class AuthController extends Controller
{
    public function showLogin(Request $request): Response
    {
        return Inertia::render('Auth/Login', ['forShops' => $this->intendsShowroom($request)]);
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt($credentials, $request->boolean('remember'))) {
            return back()->withErrors([
                'email' => 'The provided credentials do not match our records.',
            ])->onlyInput('email');
        }

        $request->session()->regenerate();
        $request->session()->put('locale', Auth::user()->preferred_locale ?? 'en');

        $shop = $request->user()->shops()->orderByRaw("case when shop_members.role = 'owner' then 0 else 1 end")->first();
        if ($shop) {
            $route = $shop->pivot->role === 'owner' ? 'shops.owner' : 'shops.floor';

            return redirect()->intended(route($route, $shop));
        }

        if ($showroom = Shop::defaultPublicShowroom()) {
            return redirect()->intended(route('storefront.catalogue', $showroom));
        }

        return redirect()->intended(route('studio.index'));
    }

    public function showRegister(Request $request): Response
    {
        return Inertia::render('Auth/Register', ['forShops' => $this->intendsShowroom($request)]);
    }

    private function intendsShowroom(Request $request): bool
    {
        $path = parse_url((string) $request->session()->get('url.intended'), PHP_URL_PATH);

        return Str::is(['/shops', '/shops/*'], (string) $path);
    }

    public function register(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)],
            'preferred_locale' => ['nullable', 'in:en,hi'],
            'ai_consent_accepted' => ['accepted'],
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
            'preferred_locale' => $validated['preferred_locale'] ?? 'en',
            'default_retention_days' => config('curate.privacy.default_retention_days', 30),
            'ai_consent_accepted_at' => now(),
            'tryon_credits' => config('curate.credits.starter_credits', 25),
        ]);

        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('locale', $user->preferred_locale);

        $showroom = Shop::defaultPublicShowroom();

        return redirect()->intended($showroom ? route('storefront.catalogue', $showroom) : route('studio.index'))
            ->with('success', 'Welcome to Curate AI!');
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('home');
    }
}
