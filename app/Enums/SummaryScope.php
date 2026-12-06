<?php

namespace App\Enums;

enum SummaryScope: string
{
    case AllOpinions = 'all_opinions';
    case SeparateRoom = 'separate_room';
    case CustomSubset = 'custom_subset';
}
