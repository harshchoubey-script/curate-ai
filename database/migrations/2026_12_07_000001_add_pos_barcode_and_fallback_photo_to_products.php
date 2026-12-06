<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shops', function (Blueprint $table): void {
            $table->string('pos_api_key', 80)->nullable()->after('credit_balance');
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->string('barcode', 64)->nullable()->after('code');
            $table->string('photo_path')->nullable()->change();
            $table->string('pending_photo_path')->nullable()->after('photo_path');
            $table->string('photo_source', 24)->default('owner')->after('pending_photo_path');
            $table->unique(['shop_id', 'barcode']);
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropUnique(['shop_id', 'barcode']);
            $table->dropColumn(['barcode', 'pending_photo_path', 'photo_source']);
        });

        Schema::table('shops', function (Blueprint $table): void {
            $table->dropColumn('pos_api_key');
        });
    }
};
