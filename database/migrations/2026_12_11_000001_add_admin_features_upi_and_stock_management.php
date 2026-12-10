<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shops', function (Blueprint $table): void {
            if (! Schema::hasColumn('shops', 'upi_id')) {
                $table->string('upi_id', 120)->nullable()->after('whatsapp_number');
            }
            if (! Schema::hasColumn('shops', 'upi_payee_name')) {
                $table->string('upi_payee_name', 120)->nullable()->after('upi_id');
            }
            if (! Schema::hasColumn('shops', 'feature_flags_json')) {
                $table->json('feature_flags_json')->nullable()->after('pos_api_key');
            }
        });

        Schema::table('products', function (Blueprint $table): void {
            if (! Schema::hasColumn('products', 'low_stock_threshold')) {
                $table->unsignedSmallInteger('low_stock_threshold')->default(2)->after('stock_qty');
            }
        });

        Schema::table('shop_purchase_confirmations', function (Blueprint $table): void {
            if (! Schema::hasColumn('shop_purchase_confirmations', 'payment_method')) {
                $table->string('payment_method', 32)->default('pay_at_counter')->after('decision');
            }
            if (! Schema::hasColumn('shop_purchase_confirmations', 'payment_status')) {
                $table->string('payment_status', 32)->default('pending')->after('payment_method');
            }
            if (! Schema::hasColumn('shop_purchase_confirmations', 'upi_txn_ref')) {
                $table->string('upi_txn_ref', 64)->nullable()->after('payment_status');
            }
        });

        DB::table('shops')
            ->where('slug', 'kashi-zari')
            ->whereNull('upi_id')
            ->update([
                'upi_id' => 'kashizari@upi',
                'upi_payee_name' => 'Kashi Zari Emporium',
            ]);
    }

    public function down(): void
    {
        Schema::table('shop_purchase_confirmations', function (Blueprint $table): void {
            foreach (['upi_txn_ref', 'payment_status', 'payment_method'] as $col) {
                if (Schema::hasColumn('shop_purchase_confirmations', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('products', function (Blueprint $table): void {
            if (Schema::hasColumn('products', 'low_stock_threshold')) {
                $table->dropColumn('low_stock_threshold');
            }
        });

        Schema::table('shops', function (Blueprint $table): void {
            foreach (['feature_flags_json', 'upi_payee_name', 'upi_id'] as $col) {
                if (Schema::hasColumn('shops', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
