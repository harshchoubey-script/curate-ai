<?php

namespace App\Enums;

enum RoomType: string
{
    case Group = 'group';
    case DirectOneToOne = 'direct_1to1';
}
