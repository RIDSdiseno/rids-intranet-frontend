import { Outlet, useLocation, useNavigate, matchPath } from "react-router-dom";
import { Tabs } from "antd";
import {
    CustomerServiceOutlined,
    DashboardOutlined,
    BarChartOutlined,
    SettingOutlined,
} from "@ant-design/icons";

export default function HelpdeskLayout() {
    const navigate = useNavigate();
    const location = useLocation();

    const isTicketDetail = !!matchPath("/helpdesk/tickets/:id", location.pathname);

    const activeKey = location.pathname.startsWith("/helpdesk/tickets-dashboard")
        ? "tickets-dashboard"
        : location.pathname.startsWith("/helpdesk/dashboard")
            ? "dashboard"
            : location.pathname.startsWith("/helpdesk/email-templates")
                ? "templates"
                : "tickets";

    const items = [
        {
            key: "tickets",
            label: (
                <span className="flex items-center gap-2">
                    <CustomerServiceOutlined />
                    Tickets
                </span>
            ),
        },
        {
            key: "dashboard",
            label: (
                <span className="flex items-center gap-2">
                    <DashboardOutlined />
                    Dashboard técnicos
                </span>
            ),
        },
        {
            key: "tickets-dashboard",
            label: (
                <span className="flex items-center gap-2">
                    <BarChartOutlined />  {/* ← diferente al de técnicos */}
                    Dashboard empresas
                </span>
            ),
        },
        {
            key: "templates",
            label: (
                <span className="flex items-center gap-2">
                    <SettingOutlined />
                    Configuración
                </span>
            ),
        },
    ];

    return (
        <div
            className={
                isTicketDetail
                    ? "min-h-screen bg-gradient-to-b from-slate-50 to-slate-100/70"
                    : "pagina-fondo-completo relative overflow-hidden bg-gradient-to-b from-white via-white to-cyan-50"
            }
        >
            {isTicketDetail ? (
                <div className="w-full px-0 py-0">
                    <Outlet />
                </div>
            ) : (
                <>
                    {/* Fondo decorativo (mismo de Mantenciones remotas y Visitas) */}
                    <div className="pointer-events-none absolute inset-0 -z-10">
                        <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
                        <div className="absolute -top-32 -left-32 w-[60vw] max-w-[520px] aspect-square rounded-full blur-3xl bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40" />
                        <div className="absolute -bottom-40 -right-40 w-[65vw] max-w-[560px] aspect-square rounded-full blur-3xl bg-gradient-to-tr from-fuchsia-200 to-cyan-200 opacity-40" />
                    </div>

                    <div className="max-w-[1600px] mx-auto w-full px-3 sm:px-4 md:px-6 lg:px-8 pt-4 sm:pt-6 pb-10">
                        <div className="relative mb-4 overflow-hidden rounded-2xl sm:rounded-3xl border border-cyan-200 bg-white/80 backdrop-blur-xl shadow-sm">
                            <div className="pointer-events-none absolute inset-0 opacity-60 bg-[conic-gradient(from_180deg_at_50%_50%,rgba(14,165,233,0.06),transparent_30%,rgba(99,102,241,0.06),transparent_60%,rgba(236,72,153,0.06),transparent_90%)]" />

                            <div className="relative flex flex-col gap-4 px-4 sm:px-6 pt-5 pb-3 md:flex-row md:items-center md:justify-between">
                                <div>
                                    <h1 className="m-0 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                                        Centro de{" "}
                                        <span className="bg-gradient-to-r from-cyan-600 to-indigo-600 bg-clip-text text-transparent">
                                            Soporte
                                        </span>
                                    </h1>
                                    <p className="mt-1 text-xs sm:text-sm text-slate-600">
                                        Gestión de tickets, métricas y configuración
                                    </p>
                                </div>
                            </div>

                            <div className="relative border-t border-cyan-100 px-4 md:px-6">
                                <Tabs
                                    activeKey={activeKey}
                                    onChange={(key) => {
                                        if (key === "tickets") navigate("/helpdesk");
                                        if (key === "dashboard") navigate("/helpdesk/dashboard");
                                        if (key === "tickets-dashboard") navigate("/helpdesk/tickets-dashboard");
                                        if (key === "templates") navigate("/helpdesk/email-templates");
                                    }}
                                    items={items}
                                    className="helpdesk-tabs"
                                />
                            </div>
                        </div>

                        <Outlet />
                    </div>
                </>
            )}
        </div>
    );
}