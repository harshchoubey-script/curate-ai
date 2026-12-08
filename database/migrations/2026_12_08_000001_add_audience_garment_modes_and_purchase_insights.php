<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->string('audience', 24)->nullable()->after('category');
            $table->string('garment_type', 64)->nullable()->after('audience');
            $table->unsignedInteger('stock_qty')->default(3)->after('price_inr');
            $table->json('extra_photos_json')->nullable()->after('pending_photo_path');
        });

        Schema::table('shop_customer_visits', function (Blueprint $table): void {
            $table->string('audience_preference', 24)->nullable()->after('preferred_category');
        });

        Schema::create('shop_purchase_confirmations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shop_customer_visit_id')->nullable()->constrained()->nullOnDelete();
            $table->string('audience', 24)->nullable();
            $table->string('garment_type', 64)->nullable();
            $table->unsignedSmallInteger('quantity')->default(1);
            $table->unsignedInteger('unit_price_inr')->default(0);
            $table->string('decision', 24)->default('confirmed');
            $table->string('notes', 300)->nullable();
            $table->timestamps();

            $table->index(['shop_id', 'decision', 'created_at']);
            $table->index(['shop_id', 'audience']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_purchase_confirmations');

        Schema::table('shop_customer_visits', function (Blueprint $table): void {
            $table->dropColumn(['audience_preference']);
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn(['audience', 'garment_type', 'stock_qty', 'extra_photos_json']);
        });
    }
};
