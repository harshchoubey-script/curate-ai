<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopEnquiry;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ShopEnquiryController extends Controller
{
    public function record(Request $request, Shop $shop, Product $product): RedirectResponse
    {
        $this->authorize('view', $shop);
        $data = $request->validate([
            'request_key' => ['required', 'uuid'],
            'status' => ['required', Rule::in(['confirmed', 'sold'])],
            'name' => ['nullable', 'string', 'max:120'],
        ]);
        $product->enquiries()->firstOrCreate(['request_key' => $data['request_key']], [
            ...$data, 'handled_by' => $request->user()->id,
            'confirmed_at' => now(), 'sold_at' => $data['status'] === 'sold' ? now() : null,
        ]);

        return back()->with('success', 'Outcome recorded.');
    }

    public function update(Request $request, Shop $shop, ShopEnquiry $enquiry): RedirectResponse
    {
        $this->authorize('view', $shop);
        $next = $request->validate(['status' => ['required', Rule::in(['confirmed', 'visited', 'sold', 'closed'])]])['status'];
        DB::transaction(function () use ($enquiry, $next, $request): void {
            $entry = ShopEnquiry::lockForUpdate()->findOrFail($enquiry->id);
            if ($entry->status === $next) {
                return;
            }
            $allowed = match ($entry->status) {
                'requested' => ['confirmed', 'visited', 'sold', 'closed'],
                'confirmed' => ['visited', 'sold', 'closed'],
                'visited' => ['sold', 'closed'],
                default => [],
            };
            if (! in_array($next, $allowed, true)) {
                throw ValidationException::withMessages(['status' => 'This enquiry has already moved past that stage.']);
            }
            $entry->update([
                'status' => $next, 'handled_by' => $request->user()->id,
                'confirmed_at' => $entry->confirmed_at ?? ($next === 'closed' ? null : now()),
                'sold_at' => $next === 'sold' ? now() : null,
            ]);
        });

        return back()->with('success', 'Enquiry updated.');
    }
}
