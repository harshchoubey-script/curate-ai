<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('personal_photos', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('label', 120)->default('My Photo');
            $table->string('disk', 32)->default('local');
            $table->string('path');
            $table->boolean('consent_confirmed')->default(false);
            $table->string('consent_subject_type', 40)->default('self');
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['user_id', 'created_at']);
        });

        Schema::create('looks', function (Blueprint $table) {
            $table->id();
            $table->ulid('public_id')->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('personal_photo_id')->nullable()->constrained('personal_photos')->nullOnDelete();
            $table->string('title', 160);
            $table->string('category', 40)->default('saree');
            $table->string('disk', 32)->default('local');
            $table->string('product_image_path');
            $table->string('generated_image_path')->nullable();
            $table->string('generation_status', 32)->default('pending')->index();
            $table->string('generation_provider', 40)->nullable();
            $table->json('generation_meta')->nullable();
            $table->string('shop_name', 160)->nullable();
            $table->unsignedInteger('price_inr')->nullable();
            $table->text('notes')->nullable();
            $table->boolean('is_shortlisted')->default(true);
            $table->boolean('is_pinned_compare')->default(false);
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['user_id', 'is_shortlisted', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('looks');
        Schema::dropIfExists('personal_photos');
    }
};
