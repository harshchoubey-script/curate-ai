import { Field } from '@/components/ShowroomLayout';

export interface SettingsInput {
    name: string;
    whatsapp_number: string;
    brand_colour: string;
    monthly_limit: number;
}

interface Props {
    values: SettingsInput;
    change: <K extends keyof SettingsInput>(key: K, value: SettingsInput[K]) => void;
}

export default function ShopSettingsFields({ values, change }: Props) {
    return (
        <>
            <Field title="Showroom name">
                <input
                    required
                    maxLength={120}
                    value={values.name}
                    onChange={(e) => change('name', e.target.value)}
                    placeholder="Your Boutique Name"
                />
            </Field>
            <Field title="WhatsApp number with country code">
                <input
                    required
                    type="tel"
                    pattern="[1-9][0-9]{6,14}"
                    maxLength={15}
                    value={values.whatsapp_number}
                    onChange={(e) => change('whatsapp_number', e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="919876543210"
                />
            </Field>
            <div className="shop-pair">
                <Field title="Brand colour">
                    <input
                        type="color"
                        value={values.brand_colour}
                        onChange={(e) => change('brand_colour', e.target.value)}
                    />
                </Field>
                <Field title="Monthly try-on limit">
                    <input
                        required
                        type="number"
                        min={0}
                        max={100000}
                        value={values.monthly_limit}
                        onChange={(e) => change('monthly_limit', Number(e.target.value))}
                    />
                </Field>
            </div>
        </>
    );
}
