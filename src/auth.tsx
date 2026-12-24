import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { AuthKitProvider, useAuth } from '@workos-inc/authkit-react';
import { ConvexProviderWithAuthKit } from '@convex-dev/workos';
import { ConvexProvider, ConvexReactClient, useConvexAuth } from 'convex/react';

const RETURN_KEY = 'tutorpen-studio-return';

// WorkOS AuthKit gives parents and students real accounts. It is optional at
// runtime: with no client id the studio still opens straight into Judge Demo.
type Account = {
  configured: boolean;
  loading: boolean;
  signedIn: boolean;
  name: string | null;
  signIn: () => void;
  signUp: () => void;
  signOut: () => void;
};

const none: Account = {
  configured: false,
  loading: false,
  signedIn: false,
  name: null,
  signIn: () => {},
  signUp: () => {},
  signOut: () => {},
};

const AccountContext = createContext<Account>(none);
export const useAccount = () => useContext(AccountContext);

const clientId = import.meta.env.VITE_WORKOS_CLIENT_ID as string | undefined;
const redirectUri =
  (import.meta.env.VITE_WORKOS_REDIRECT_URI as string | undefined) ??
  `${window.location.origin}/callback`;

function AccountBridge({ children }: { children: ReactNode }) {
  const { user, signIn, signUp, signOut } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const account = useMemo<Account>(
    () => ({
      configured: true,
      loading: isLoading,
      signedIn: isAuthenticated,
      name: user?.firstName ?? user?.email ?? null,
      signIn: () => {
        sessionStorage.setItem(RETURN_KEY, window.location.pathname);
        void signIn();
      },
      signUp: () => void signUp(),
      signOut: () => void signOut({ returnTo: window.location.origin }),
    }),
    [user, isLoading, isAuthenticated, signIn, signUp, signOut],
  );
  return (
    <AccountContext.Provider value={account}>
      {children}
    </AccountContext.Provider>
  );
}

export function StudioProviders({
  client,
  children,
}: {
  client: ConvexReactClient;
  children: ReactNode;
}) {
  if (!clientId)
    return <ConvexProvider client={client}>{children}</ConvexProvider>;
  return (
    <AuthKitProvider
      clientId={clientId}
      redirectUri={redirectUri}
      devMode
      onRedirectCallback={() => {
        const back = sessionStorage.getItem(RETURN_KEY);
        sessionStorage.removeItem(RETURN_KEY);
        if (back?.startsWith('/parent/')) window.location.replace(back);
        else window.history.replaceState({}, '', '/');
      }}
    >
      <ConvexProviderWithAuthKit client={client} useAuth={useAuth}>
        <AccountBridge>{children}</AccountBridge>
      </ConvexProviderWithAuthKit>
    </AuthKitProvider>
  );
}
