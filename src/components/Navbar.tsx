'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  BarChart2,
  ClipboardList,
  Database,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PackagePlus,
  Settings,
  ShoppingCart,
  X,
} from 'lucide-react';

const navItems = [
  { href: '/statistics', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/inventory', label: 'Inventory', icon: Database },
  { href: '/sales', label: 'Sales', icon: ShoppingCart },
  { href: '/stock-count', label: 'Stock Count', icon: ClipboardList },
  { href: '/reports', label: 'Reports', icon: BarChart2 },
  { href: '/add/single', label: 'Single Add', icon: PackagePlus },
  { href: '/add/bulk', label: 'Bulk Add', icon: Layers },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel = useMemo(
    () => navItems.find((item) => item.href === pathname)?.label ?? 'StockMind',
    [pathname]
  );

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#f3c6cc] bg-white/95 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-3">
          <Link
            href="/statistics"
            className="flex items-center gap-3 min-w-0"
            onClick={() => setMobileOpen(false)}
          >
            <div className="w-8 h-8 relative rounded-lg overflow-hidden border border-[#f3c6cc] bg-white">
              <Image src="/aiec-logo.png" alt="AIEC" fill className="object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-[#1f2937] text-sm font-semibold tracking-wide">
                StockMind
              </div>
              <div className="text-[10px] text-[#6b7280] font-medium uppercase tracking-[0.2em]">
                RFID Inventory
              </div>
            </div>
            <span className="hidden xl:inline-flex text-[10px] text-[#9f1027] border border-[#f3c6cc] px-2 py-1 rounded-full bg-[#fff0f2]">
              {activeLabel}
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1 rounded-2xl p-1 border border-[#f3c6cc] bg-[#fffafa]">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#c8102e] text-white shadow-[0_6px_16px_rgba(200,16,46,0.25)]'
                      : 'text-[#6b7280] hover:text-[#9f1027] hover:bg-[#fff0f2]'
                  }`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2 text-xs text-[#6b7280] rounded-full border border-[#f3c6cc] bg-[#fffafa] px-2.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#c8102e] scan-pulse" />
              Live
            </div>
            <button
              onClick={handleLogout}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-[#6b7280] border border-[#f3c6cc] hover:text-[#9f1027] hover:border-[#c8102e] hover:bg-[#fff0f2] transition-colors"
              title="Sign out"
            >
              <LogOut size={13} />
              Sign out
            </button>
            <button
              className="lg:hidden p-2 rounded-lg text-[#6b7280] border border-[#f3c6cc] hover:text-[#9f1027] hover:bg-[#fff0f2] transition-colors"
              onClick={() => setMobileOpen((open) => !open)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-[#f3c6cc] bg-white/98 backdrop-blur-xl">
          <nav className="px-4 py-4 flex flex-col gap-1">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                    active
                      ? 'bg-[#c8102e] text-white font-medium'
                      : 'text-[#6b7280] hover:text-[#9f1027] hover:bg-[#fff0f2]'
                  }`}
                >
                  <Icon size={16} />
                  {label}
                </Link>
              );
            })}
            <button
              onClick={() => {
                setMobileOpen(false);
                void handleLogout();
              }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#6b7280] border border-[#f3c6cc] mt-3 hover:text-[#9f1027] hover:border-[#c8102e] hover:bg-[#fff0f2] transition-colors"
            >
              <LogOut size={16} />
              Sign out
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
