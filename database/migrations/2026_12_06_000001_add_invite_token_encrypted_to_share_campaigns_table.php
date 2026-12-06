<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('share_campaigns', function (Blueprint $table): void {
            $table->text('invite_token_encrypted')->nullable()->after('invite_token_hash');
        });
    }

    public function down(): void
    {
        Schema::table('share_campaigns', function (Blueprint $table): void {
            $table->dropColumn('invite_token_encrypted');
        });
    }
};
