
'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Users } from 'lucide-react';

import { useAuth } from '@/lib/auth';
import { getUsers, updateUserStatus } from '@/lib/api';
import type { AdminUser } from '@/types';

export default function UserManagement() {
  const { session, isReady } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!session?.accessToken) return;

    setLoading(true);
    setError('');

    try {
      const result = await getUsers(session.accessToken);
      setUsers(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load users.'
      );
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken]);

  useEffect(() => {
    if (isReady && session?.accessToken) {
      void loadUsers();
    }
  }, [isReady, session?.accessToken, loadUsers]);

  async function handleStatusChange(user: AdminUser) {
    if (!session?.accessToken || user.id === session.user.id) return;

    setUpdatingId(user.id);
    setError('');

    try {
      const updatedUser = await updateUserStatus(
        user.id,
        !user.isActive,
        session.accessToken
      );

      setUsers((currentUsers) =>
        currentUsers.map((item) =>
          item.id === updatedUser.id ? updatedUser : item
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update user status.'
      );
    } finally {
      setUpdatingId(null);
    }
  }

  if (!isReady || loading) {
    return (
      <main className="p-8 text-center text-sm text-ink-muted">
        Loading users...
      </main>
    );
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">All Users</h2>
          <p className="mt-1 text-sm text-ink-muted">
            View and manage registered Padmavati users.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="rounded-xl border border-line bg-white">
        <div className="flex items-center gap-3 border-b border-line p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-light-blue text-brand-blue">
            <Users size={20} />
          </div>
          <div>
            <p className="font-semibold text-ink">Registered Users</p>
            <p className="text-xs text-ink-muted">
              {users.length} users found
            </p>
          </div>
        </div>

        {users.length === 0 && !error ? (
          <p className="p-8 text-center text-sm text-ink-muted">
            No users found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-canvas text-xs uppercase text-ink-muted">
                <tr>
                  <th className="px-5 py-4 font-semibold">Name</th>
                  <th className="px-5 py-4 font-semibold">Phone</th>
                  <th className="px-5 py-4 font-semibold">Role</th>
                  <th className="px-5 py-4 font-semibold">Joined</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {users.map((user) => {
                  const isCurrentUser = user.id === session?.user.id;
                  const isUpdating = updatingId === user.id;

                  return (
                    <tr key={user.id} className="hover:bg-canvas/60">
                      <td className="px-5 py-4 font-medium text-ink">
                        {user.name || 'Unnamed User'}
                        {isCurrentUser && (
                          <span className="ml-2 text-xs text-ink-muted">
                            (You)
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-ink-muted">
                        {user.phone}
                      </td>

                      <td className="px-5 py-4 text-ink">
                        {user.role}
                      </td>

                      <td className="px-5 py-4 text-ink-muted">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            user.isActive
                              ? 'bg-green-50 text-green-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {user.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <button
                          type="button"
                          disabled={isCurrentUser || isUpdating}
                          onClick={() => void handleStatusChange(user)}
                          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
                          title={
                            isCurrentUser
                              ? 'You cannot deactivate your own account'
                              : undefined
                          }
                        >
                          {isUpdating
                            ? 'Updating...'
                            : user.isActive
                              ? 'Deactivate'
                              : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
