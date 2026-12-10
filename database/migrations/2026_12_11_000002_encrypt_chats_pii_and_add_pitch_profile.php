<?php

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shops', function (Blueprint $table): void {
            if (! Schema::hasColumn('shops', 'brand_tagline')) {
                $table->string('brand_tagline', 180)->nullable()->after('brand_colour');
            }
            if (! Schema::hasColumn('shops', 'industry_preset')) {
                $table->string('industry_preset', 48)->default('ethnic_bridal')->after('brand_tagline');
            }
        });

        Schema::table('shop_customer_visits', function (Blueprint $table): void {
            $table->text('phone')->change();
            $table->text('name')->nullable()->change();
        });

        Schema::table('shop_enquiries', function (Blueprint $table): void {
            $table->text('name')->nullable()->change();
            $table->text('contact')->nullable()->change();
        });

        Schema::table('shop_purchase_confirmations', function (Blueprint $table): void {
            if (Schema::hasColumn('shop_purchase_confirmations', 'upi_txn_ref')) {
                $table->text('upi_txn_ref')->nullable()->change();
            }
            if (Schema::hasColumn('shop_purchase_confirmations', 'notes')) {
                $table->text('notes')->nullable()->change();
            }
        });

        $targets = [
            'shop_circle_messages' => ['body', 'transcript', 'translated_text'],
            'shop_floor_messages' => ['body'],
            'room_messages' => ['body', 'transcript', 'translated_text'],
            'shop_circle_summaries' => ['summary_text'],
            'ai_summaries' => ['summary_text', 'customer_correction_note'],
            'shop_customer_visits' => ['phone', 'name'],
            'shop_enquiries' => ['name', 'contact'],
            'shop_purchase_confirmations' => ['upi_txn_ref', 'notes'],
        ];

        foreach ($targets as $table => $columns) {
            if (! Schema::hasTable($table)) {
                continue;
            }

            $activeColumns = array_values(array_filter(
                $columns,
                fn (string $column): bool => Schema::hasColumn($table, $column),
            ));

            if ($activeColumns === []) {
                continue;
            }

            DB::table($table)
                ->select(array_merge(['id'], $activeColumns))
                ->orderBy('id')
                ->chunkById(200, function ($rows) use ($table, $activeColumns): void {
                    foreach ($rows as $row) {
                        $updates = [];
                        foreach ($activeColumns as $col) {
                            $raw = $row->{$col} ?? null;
                            if (is_string($raw) && $raw !== '' && ! str_starts_with($raw, GracefulEncryptedString::PREFIX)) {
                                $updates[$col] = GracefulEncryptedString::PREFIX.Crypt::encryptString($raw);
                            }
                        }

                        if ($updates !== []) {
                            DB::table($table)->where('id', $row->id)->update($updates);
                        }
                    }
                });
        }
    }

    public function down(): void
    {
        Schema::table('shops', function (Blueprint $table): void {
            foreach (['industry_preset', 'brand_tagline'] as $col) {
                if (Schema::hasColumn('shops', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
