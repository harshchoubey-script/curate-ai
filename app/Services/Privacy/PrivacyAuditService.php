<?php

namespace App\Services\Privacy;

use App\Models\PrivacyAuditLog;
use Illuminate\Http\Request;

class PrivacyAuditService
{
    public function log(
        ?int $userId,
        string $actorType,
        ?string $actorId,
        string $action,
        ?string $subjectType = null,
        ?string $subjectId = null,
        array $metadata = [],
        ?Request $request = null,
    ): PrivacyAuditLog {
        return PrivacyAuditLog::create([
            'user_id' => $userId,
            'actor_type' => $actorType,
            'actor_id' => $actorId,
            'action' => $action,
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'metadata' => $metadata,
            'ip_address' => $request?->ip(),
        ]);
    }
}
