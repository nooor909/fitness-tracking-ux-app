import { useState } from 'react';
import { RolePages, type StaffProps } from '../../navigation/RolePages';
import { AdminDashboard } from '../../views/AdminDashboard';
import { AccountCenter } from '../shared/AccountCenter';
import { sections } from '../../services/admin';

export function AdminPages({ token, profile, session }: StaffProps) {
  const [page, select] = useState<string>(sections[0].name);
  const pages = sections.map(section => ({
    name: section.name,
    content: <AdminDashboard key={section.path} token={token} actor={profile.id} section={section.path} />,
  }));
  return <RolePages profile={profile} selectedPage={page} onSelect={select} pages={[
    ...pages,
    { name: 'Profile', content: <AccountCenter session={session} initialPage="Profile"
      staff={{role:'admin'}} onClose={() => select(sections[0].name)} /> },
  ]} />;
}
