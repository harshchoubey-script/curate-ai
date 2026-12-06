<?php

namespace App\Enums;

enum SharingMode: string
{
    case PrivateGroup = 'private_group';
    case IndividualFeedback = 'individual_feedback';
    case CustomSharing = 'custom_sharing';
}
