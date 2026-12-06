<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_summaries', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('share_campaign_id')->constrained('share_campaigns')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('scope_type', 24); // all_opinions, separate_room, custom_subset
            $table->json('included_room_ids');
            $table->json('included_participant_ids')->nullable();
            $table->string('locale', 10)->default('en');
            $table->text('summary_text');
            $table->json('structured_payload');
            $table->string('provider', 40)->default('mock');
            $table->boolean('is_customer_corrected')->default(false);
            $table->text('customer_correction_note')->nullable();
            $table->boolean('is_disregarded')->default(false);
            $table->boolean('owner_only')->default(true);
            $table->timestamps();

            $table->index(['share_campaign_id', 'created_at']);
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('privacy_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('actor_type', 24); // customer, guest, system
            $table->string('actor_id', 64)->nullable();
            $table->string('action', 64)->index();
            $table->string('subject_type', 64)->nullable();
            $table->string('subject_id', 64)->nullable();
            $table->json('metadata')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('privacy_audit_logs');
        Schema::dropIfExists('ai_summaries');
    }
};
