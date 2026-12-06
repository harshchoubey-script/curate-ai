<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shop_circle_rooms', function (Blueprint $table): void {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shop_customer_visit_id')->constrained()->cascadeOnDelete();
            $table->string('room_type', 24)->default('group');
            $table->string('name', 120);
            $table->string('invite_token', 64)->unique();
            $table->timestamps();

            $table->index(['shop_customer_visit_id', 'room_type']);
        });

        Schema::create('shop_circle_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_circle_room_id')->constrained()->cascadeOnDelete();
            $table->string('sender_type', 16);
            $table->string('sender_name', 100);
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('preview_public_id', 32)->nullable();
            $table->text('body');
            $table->string('vote_value', 16)->nullable();
            $table->json('reactions_json')->nullable();
            $table->timestamps();

            $table->index(['shop_circle_room_id', 'id']);
        });

        Schema::create('shop_circle_summaries', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('shop_customer_visit_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shop_circle_room_id')->nullable()->constrained()->nullOnDelete();
            $table->string('scope_type', 24);
            $table->text('summary_text');
            $table->json('explicit_votes_json')->nullable();
            $table->json('inferred_sentiment_json')->nullable();
            $table->json('highlights_json')->nullable();
            $table->unsignedInteger('message_count')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_circle_summaries');
        Schema::dropIfExists('shop_circle_messages');
        Schema::dropIfExists('shop_circle_rooms');
    }
};
