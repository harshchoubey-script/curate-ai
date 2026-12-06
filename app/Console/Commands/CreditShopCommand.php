<?php

namespace App\Console\Commands;

use App\Models\Shop;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CreditShopCommand extends Command
{
    protected $signature = 'curate:credit-shop {slug} {credits} {receipt : Unique paid invoice or receipt reference}';

    protected $description = 'Apply prepaid showroom credits once per paid receipt.';

    public function handle(): int
    {
        $credits = filter_var($this->argument('credits'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000000]]);
        $receipt = trim($this->argument('receipt'));
        $shop = Shop::where('slug', $this->argument('slug'))->first();
        if (! $credits || ! $shop || $receipt === '' || mb_strlen($receipt) > 90) {
            $this->error('Provide an existing showroom, 1 to 1,000,000 credits, and a receipt of up to 90 characters.');

            return self::FAILURE;
        }
        $applied = DB::transaction(function () use ($shop, $credits, $receipt): bool {
            $inserted = DB::table('shop_credit_topups')->insertOrIgnore([
                'shop_id' => $shop->id, 'credits' => $credits, 'reference' => 'paid-'.$receipt,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            if ($inserted) {
                $shop->increment('credit_balance', $credits);
            }

            return (bool) $inserted;
        });
        $this->info($applied ? 'Credits added.' : 'This receipt was already applied.');

        return self::SUCCESS;
    }
}
