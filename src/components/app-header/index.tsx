'use client';

import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Baseball, ListTodo, User, DoorClosed } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { NavButton } from './nav-button';
import type { UserProfile } from '@/types/user-profile';

interface AppHeaderProps {
  userProfile: UserProfile;
}

/**
 * First user-perceived character, so emoji like 🔥 or 🇺🇸 aren't split in half.
 * Firefox before 125 lacks Intl.Segmenter; whole code points are the fallback there.
 */
function firstCharacter(text: string | undefined): string | undefined {
  if (!text) return undefined;
  if (typeof Intl.Segmenter !== 'function') return Array.from(text)[0];
  const [first] = new Intl.Segmenter().segment(text);
  return first?.segment;
}

/** Only an https link opens as the profile; anything else Yahoo sends hides the button */
function isHttpsUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function AppHeader({ userProfile }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = () => {
    signOut({ redirect: true, callbackUrl: '/' });
  };

  return (
    <header className="flex justify-between items-center px-6 py-4 border-b">
      {/* Left side: Avatar + Welcome */}
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarImage src={userProfile.imageUrl || ''} alt="User Profile" />
          <AvatarFallback className="bg-[#7d2eff] text-white font-semibold">
            {firstCharacter(userProfile.displayName)?.toUpperCase() || 'U'}
          </AvatarFallback>
        </Avatar>
        <span className="text-lg font-semibold">
          Welcome, {userProfile.displayName || 'User'}
        </span>
      </div>

      {/* Right side: Navigation */}
      <nav className="flex items-center gap-1">
        <NavButton
          icon={<Baseball className="h-4 w-4" />}
          label="Players"
          onClick={() => router.push('/')}
          isActive={pathname === '/'}
        />
        <NavButton
          icon={<ListTodo className="h-4 w-4" />}
          label="Draft List"
          onClick={() => router.push('/draft-list')}
          isActive={pathname === '/draft-list'}
        />
        <Separator orientation="vertical" className="h-6 mx-0.5" />
        {isHttpsUrl(userProfile.profileUrl) && (
          <NavButton
            icon={<User className="h-4 w-4" />}
            label="Profile"
            href={userProfile.profileUrl}
            external
          />
        )}
        <NavButton
          icon={<DoorClosed className="h-4 w-4" />}
          label="Sign Out"
          onClick={handleSignOut}
        />
      </nav>
    </header>
  );
}
