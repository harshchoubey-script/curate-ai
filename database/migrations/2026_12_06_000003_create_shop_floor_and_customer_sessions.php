<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shop_customer_visits', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->string('customer_code', 24);
            $table->char('session_token_hash', 64)->nullable()->index();
            $table->string('phone', 20);
            $table->string('name', 120)->nullable();
            $table->string('otp_hash', 255)->nullable();
            $table->timestamp('otp_expires_at')->nullable();
            $table->timestamp('verified_at')->nullable()->index();
            $table->unsignedInteger('budget_min')->nullable();
            $table->unsignedInteger('budget_max')->nullable();
            $table->string('preferred_colour', 60)->nullable();
            $table->string('preferred_category', 40)->nullable();
            $table->string('status', 24)->default('browsing');
            $table->timestamp('last_active_at')->nullable();
            $table->timestamps();
            $table->unique(['shop_id', 'customer_code']);
        });

        Schema::create('shop_customer_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_customer_visit_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->boolean('liked')->default(false);
            $table->boolean('in_cart')->default(false);
            $table->string('salesman_status', 24)->default('pending');
            $table->timestamps();
            $table->unique(['shop_customer_visit_id', 'product_id']);
        });

        Schema::create('shop_floor_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shop_customer_visit_id')->constrained()->cascadeOnDelete();
            $table->string('sender_type', 16);
            $table->foreignId('sender_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->text('body');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['shop_customer_visit_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_floor_messages');
        Schema::dropIfExists('shop_customer_items');
        Schema::dropIfExists('shop_customer_visits');
    }
};
