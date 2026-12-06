<?php

namespace Tests\Unit;

use App\Services\AI\Providers\HuggingFaceIdmVtonProvider;
use Illuminate\Support\Facades\Process;
use RuntimeException;
use Tests\TestCase;

class HuggingFaceIdmVtonProviderTest extends TestCase
{
    public function test_it_invokes_gradio_script_and_reads_generated_output(): void
    {
        $personFile = tempnam(sys_get_temp_dir(), 'person_');
        $garmentFile = tempnam(sys_get_temp_dir(), 'garm_');
        file_put_contents($personFile, 'person-bytes');
        file_put_contents($garmentFile, 'garment-bytes');

        Process::fake(function ($process) {
            $command = is_array($process->command) ? $process->command : [];
            $outputPath = $command[5] ?? null;
            if ($outputPath) {
                file_put_contents($outputPath, 'png-result-bytes');
            }

            return Process::result(output: json_encode([
                'ok' => true,
                'space' => 'yisol/IDM-VTON',
                'output' => $outputPath,
            ]));
        });

        $provider = new HuggingFaceIdmVtonProvider;
        $result = $provider->generateLook($personFile, $garmentFile, ['category' => 'western', 'title' => 'shirt']);

        @unlink($personFile);
        @unlink($garmentFile);

        $this->assertEquals('hf_idm_vton', $result->provider);
        $this->assertEquals('png', $result->extension);
        $this->assertEquals('png-result-bytes', $result->imageBytes);
    }

    public function test_it_throws_clear_error_when_space_fails(): void
    {
        $personFile = tempnam(sys_get_temp_dir(), 'person_');
        $garmentFile = tempnam(sys_get_temp_dir(), 'garm_');
        file_put_contents($personFile, 'person-bytes');
        file_put_contents($garmentFile, 'garment-bytes');

        Process::fake([
            '*' => Process::result(
                output: json_encode(['ok' => false, 'error' => 'yisol/IDM-VTON: ZeroGPU quota exceeded']),
                exitCode: 1,
            ),
        ]);

        $provider = new HuggingFaceIdmVtonProvider;

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('ZeroGPU quota exceeded');

        try {
            $provider->generateLook($personFile, $garmentFile);
        } finally {
            @unlink($personFile);
            @unlink($garmentFile);
        }
    }
}
