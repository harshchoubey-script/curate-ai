<?php

namespace App\Services\Sms;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class OtpDeliveryService
{
    /**
     * Dispatch a one-time verification code using the configured showroom driver.
     *
     * @return array{channel: string, demo_otp: ?string}
     */
    public function send(string $phone, string $otp, string $shopName): array
    {
        $driver = strtolower((string) config('curate.otp_driver', 'demo'));

        return match ($driver) {
            'whatsapp_cloud' => $this->sendViaWhatsAppCloud($phone, $otp, $shopName),
            'twilio' => $this->sendViaTwilio($phone, $otp, $shopName),
            'msg91' => $this->sendViaMsg91($phone, $otp, $shopName),
            'log' => $this->sendViaLog($phone, $otp, $shopName),
            default => ['channel' => 'demo', 'demo_otp' => $otp],
        };
    }

    /**
     * @return array{channel: string, demo_otp: ?string}
     */
    private function sendViaLog(string $phone, string $otp, string $shopName): array
    {
        Log::info('Showroom OTP dispatched via log driver', [
            'shop' => $shopName,
            'masked_phone' => substr($phone, 0, 3).'***'.substr($phone, -4),
            'otp' => $otp,
        ]);

        return ['channel' => 'log', 'demo_otp' => null];
    }

    /**
     * @return array{channel: string, demo_otp: ?string}
     */
    private function sendViaWhatsAppCloud(string $phone, string $otp, string $shopName): array
    {
        $token = (string) config('curate.otp.whatsapp_token');
        $phoneNumberId = (string) config('curate.otp.whatsapp_phone_number_id');
        $template = (string) config('curate.otp.whatsapp_template', 'curate_showroom_otp');

        if ($token === '' || $phoneNumberId === '') {
            return $this->sendViaLog($phone, $otp, $shopName);
        }

        $response = Http::withToken($token)
            ->timeout(10)
            ->post("https://graph.facebook.com/v21.0/{$phoneNumberId}/messages", [
                'messaging_product' => 'whatsapp',
                'to' => ltrim($phone, '+'),
                'type' => 'template',
                'template' => [
                    'name' => $template,
                    'language' => ['code' => 'en'],
                    'components' => [
                        [
                            'type' => 'body',
                            'parameters' => [
                                ['type' => 'text', 'text' => $otp],
                            ],
                        ],
                    ],
                ],
            ]);

        if (! $response->successful()) {
            throw new RuntimeException('Unable to deliver WhatsApp OTP right now. Please try again shortly.');
        }

        return ['channel' => 'whatsapp', 'demo_otp' => null];
    }

    /**
     * @return array{channel: string, demo_otp: ?string}
     */
    private function sendViaTwilio(string $phone, string $otp, string $shopName): array
    {
        $sid = (string) config('curate.otp.twilio_sid');
        $token = (string) config('curate.otp.twilio_token');
        $from = (string) config('curate.otp.twilio_from');

        if ($sid === '' || $token === '' || $from === '') {
            return $this->sendViaLog($phone, $otp, $shopName);
        }

        $response = Http::withBasicAuth($sid, $token)
            ->asForm()
            ->timeout(10)
            ->post("https://api.twilio.com/2010-04-01/Accounts/{$sid}/Messages.json", [
                'To' => $phone,
                'From' => $from,
                'Body' => "{$otp} is your {$shopName} private showroom pass code (valid for 10 minutes).",
            ]);

        if (! $response->successful()) {
            throw new RuntimeException('Unable to deliver SMS OTP via Twilio right now.');
        }

        return ['channel' => 'sms', 'demo_otp' => null];
    }

    /**
     * @return array{channel: string, demo_otp: ?string}
     */
    private function sendViaMsg91(string $phone, string $otp, string $shopName): array
    {
        $authKey = (string) config('curate.otp.msg91_auth_key');
        $templateId = (string) config('curate.otp.msg91_template_id');

        if ($authKey === '' || $templateId === '') {
            return $this->sendViaLog($phone, $otp, $shopName);
        }

        $response = Http::withHeaders(['authkey' => $authKey])
            ->timeout(10)
            ->post('https://control.msg91.com/api/v5/otp', [
                'template_id' => $templateId,
                'mobile' => ltrim($phone, '+'),
                'otp' => $otp,
                'shop_name' => $shopName,
            ]);

        if (! $response->successful()) {
            throw new RuntimeException('Unable to deliver SMS OTP via MSG91 right now.');
        }

        return ['channel' => 'sms', 'demo_otp' => null];
    }
}
