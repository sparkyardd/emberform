/**
 * Restores the persisted Supabase session before the UI decides whether to
 * render the dashboard or the sign-in screen.
 *
 * A null getSession() result is not enough on its own to show the sign-in UI:
 * wait until Supabase has also emitted INITIAL_SESSION. This avoids exposing
 * the auth screen while the client is still restoring persisted credentials.
 * A real auth event always wins over either startup snapshot.
 */

type AuthUserLike = {
  id: string;
  email?: string;
};

type AuthSessionLike = {
  user: AuthUserLike;
} | null;

type AuthClientLike = {
  auth: {
    onAuthStateChange(
      callback: (event: string, session: AuthSessionLike) => void,
    ): { data: { subscription: { unsubscribe: () => void } } };
    getSession(): Promise<{
      data: { session: AuthSessionLike };
      error: unknown | null;
    }>;
  };
};

type AuthBootstrapHandlers = {
  onUser: (user: AuthUserLike | null) => void;
  onPasswordRecovery: () => void;
};

export function bootstrapAuthState(
  client: AuthClientLike,
  handlers: AuthBootstrapHandlers,
): () => void {
  let active = true;
  let liveAuthEventWonRace = false;
  let initialSessionEventSeen = false;
  let sessionReadCompleted = false;
  let authenticatedSnapshotFound = false;
  let initialStatePublished = false;

  const publishGuestIfReady = () => {
    if (
      !active ||
      liveAuthEventWonRace ||
      authenticatedSnapshotFound ||
      initialStatePublished ||
      !initialSessionEventSeen ||
      !sessionReadCompleted
    ) {
      return;
    }

    initialStatePublished = true;
    handlers.onUser(null);
  };

  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((event, session) => {
    if (!active) return;

    if (event === "INITIAL_SESSION") {
      initialSessionEventSeen = true;
      if (liveAuthEventWonRace) return;

      // A restored user can be rendered immediately. A null initial event is
      // confirmed by getSession() below before the sign-in screen is exposed.
      if (session?.user) {
        authenticatedSnapshotFound = true;
        initialStatePublished = true;
        handlers.onUser(session.user);
      } else {
        publishGuestIfReady();
      }
      return;
    }

    // Sign-in, sign-out, token refresh and recovery events are newer than
    // either startup snapshot and must never be overwritten by it.
    liveAuthEventWonRace = true;
    handlers.onUser(session?.user ?? null);

    if (event === "PASSWORD_RECOVERY") {
      handlers.onPasswordRecovery();
    }
  });

  void client.auth
    .getSession()
    .then(({ data, error }) => {
      if (!active || liveAuthEventWonRace || initialStatePublished) return;

      sessionReadCompleted = true;
      const user = error ? null : data.session?.user ?? null;

      if (user) {
        authenticatedSnapshotFound = true;
        initialStatePublished = true;
        handlers.onUser(user);
        return;
      }

      publishGuestIfReady();
    })
    .catch(() => {
      if (!active || liveAuthEventWonRace || initialStatePublished) return;
      sessionReadCompleted = true;
      publishGuestIfReady();
    });

  return () => {
    active = false;
    subscription.unsubscribe();
  };
}
