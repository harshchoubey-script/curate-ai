import { router, useForm } from '@inertiajs/react';
import { Errors, Field } from '@/components/ShowroomLayout';
import ShopSettingsFields from '@/components/ShopSettingsFields';
import { requestKey, type ShopSettings } from '@/lib/showroom';

export interface TeamMember {
    id: number;
    name: string;
    email: string;
    role: 'owner' | 'staff';
}

export default function ShopTeamSettings({
    shop,
    members,
    usage,
}: {
    shop: ShopSettings;
    members: TeamMember[];
    usage: number;
}) {
    const base = '/shops/' + shop.slug;
    const settings = useForm({
        name: shop.name,
        whatsapp_number: shop.whatsapp_number,
        monthly_limit: shop.monthly_limit,
        brand_colour: shop.brand_colour,
    });
    const team = useForm({ email: '' });
    const fund = useForm({ credits: 1, request_key: requestKey() });
    return (
        <div className="shop-columns">
            <form
                className="shop-form shop-panel"
                onSubmit={(e) => {
                    e.preventDefault();
                    settings.patch(base, { preserveScroll: true });
                }}
            >
                <h2>Showroom settings</h2>
                <ShopSettingsFields
                    values={settings.data}
                    change={(key, value) => settings.setData((previous) => ({ ...previous, [key]: value }))}
                />
                <Errors errors={settings.errors} />
                <button disabled={settings.processing} className="shop-primary">
                    Save settings
                </button>
            </form>
            <div className="shop-stack">
                <form
                    className="shop-panel shop-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        fund.post(base + '/credits', {
                            preserveScroll: true,
                            onSuccess: () => fund.setData('request_key', requestKey()),
                        });
                    }}
                >
                    <h2>Try-on credits</h2>
                    <p>
                        {shop.credit_balance} available · {usage} of {shop.monthly_limit} used this month
                    </p>
                    <Field title="Transfer credits from your personal balance">
                        <input
                            type="number"
                            min={1}
                            max={100000}
                            required
                            value={fund.data.credits}
                            onChange={(e) => fund.setData('credits', Number(e.target.value))}
                        />
                    </Field>
                    <Errors errors={fund.errors} />
                    <button className="shop-secondary" disabled={fund.processing}>
                        Transfer credits
                    </button>
                </form>
                <section className="shop-panel shop-stack">
                    <h2>Team access</h2>
                    <ul>
                        {members.map((m) => (
                            <li key={m.id} className="shop-list-row">
                                <div>
                                    <strong>{m.name}</strong>
                                    <p className="shop-muted">
                                        {m.email} · {m.role}
                                    </p>
                                </div>
                                {m.role === 'staff' && (
                                    <button
                                        className="shop-link"
                                        onClick={() =>
                                            router.delete(base + '/members/' + m.id, { preserveScroll: true })
                                        }
                                    >
                                        Remove access
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                    <form
                        className="shop-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            team.post(base + '/members', {
                                preserveScroll: true,
                                onSuccess: () => team.reset(),
                            });
                        }}
                    >
                        <Field title="Staff account email">
                            <input
                                type="email"
                                required
                                maxLength={190}
                                value={team.data.email}
                                onChange={(e) => team.setData('email', e.target.value)}
                            />
                        </Field>
                        <p className="shop-muted">
                            Staff can manage products and customer requests. Use the email they registered
                            with on Curate.
                        </p>
                        <Errors errors={team.errors} />
                        <button className="shop-secondary" disabled={team.processing}>
                            Add staff member
                        </button>
                    </form>
                </section>
            </div>
        </div>
    );
}
