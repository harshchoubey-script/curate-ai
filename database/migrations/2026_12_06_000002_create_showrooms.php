<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shops', function (Blueprint $table): void {
            $table->id();
            $table->string('slug', 64)->unique();
            $table->string('name', 120);
            $table->string('whatsapp_number', 15);
            $table->string('brand_colour', 7)->default('#70273D');
            $table->unsignedInteger('monthly_limit')->default(25);
            $table->unsignedInteger('credit_balance')->default(0);
            $table->timestamps();
        });
        Schema::create('shop_members', function (Blueprint $table): void {
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 12);
            $table->primary(['shop_id', 'user_id']);
        });
        Schema::create('products', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->string('code', 64);
            $table->string('name', 160);
            $table->string('category', 40);
            $table->string('colour', 80)->nullable();
            $table->string('details', 500)->nullable();
            $table->string('rack', 80)->nullable();
            $table->unsignedInteger('price_inr');
            $table->string('photo_path');
            $table->string('purchase_url', 2048)->nullable();
            $table->boolean('available')->default(true);
            $table->unsignedBigInteger('whatsapp_clicks')->default(0);
            $table->timestamps();
            $table->unique(['shop_id', 'code']);
        });
        Schema::create('shop_previews', function (Blueprint $table): void {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->char('session_hash', 64)->nullable();
            $table->uuid('request_key')->nullable();
            $table->string('status', 16)->default('pending');
            $table->string('provider', 40)->nullable();
            $table->boolean('credit_reserved')->default(true);
            $table->string('photo_path')->nullable();
            $table->string('garment_path')->nullable();
            $table->string('result_path')->nullable();
            $table->timestamp('expires_at')->index();
            $table->timestamps();
            $table->unique(['product_id', 'session_hash', 'request_key']);
            $table->index(['product_id', 'created_at']);
        });
        Schema::create('shop_enquiries', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->uuid('request_key');
            $table->string('name', 120)->nullable();
            $table->string('contact', 120)->nullable();
            $table->string('status', 16)->default('requested');
            $table->foreignId('handled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('sold_at')->nullable();
            $table->timestamps();
            $table->unique(['product_id', 'request_key']);
        });
        Schema::create('shop_credit_topups', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->string('reference', 100)->unique();
            $table->unsignedInteger('credits');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_credit_topups');
        Schema::dropIfExists('shop_enquiries');
        Schema::dropIfExists('shop_previews');
        Schema::dropIfExists('products');
        Schema::dropIfExists('shop_members');
        Schema::dropIfExists('shops');
    }
};
