<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('preferred_locale', 10)->default('en')->after('email');
            $table->unsignedInteger('default_retention_days')->nullable()->default(30)->after('preferred_locale');
            $table->timestamp('ai_consent_accepted_at')->nullable()->after('default_retention_days');
            $table->unsignedInteger('tryon_credits')->default(25)->after('ai_consent_accepted_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'preferred_locale',
                'default_retention_days',
                'ai_consent_accepted_at',
                'tryon_credits',
            ]);
        });
    }
};
