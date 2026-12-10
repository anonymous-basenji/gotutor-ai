import { useCallback, useContext, useState } from 'react';
import { Outlet } from 'react-router';
import { UserContext } from '../lib/UserProvider';
import Sidebar from '../components/Sidebar/Sidebar';

export interface AppLayoutContext {
    /** Reloads the sidebar's classes and conversations after a change. */
    refreshSidebar: () => void;
}

export default function AppLayout() {
    const user = useContext(UserContext)?.user;
    const [sidebarVersion, setSidebarVersion] = useState(0);
    const refreshSidebar = useCallback(() => setSidebarVersion(v => v + 1), []);
    const outlet = <Outlet context={{ refreshSidebar } satisfies AppLayoutContext} />;

    if (!user) {
        return outlet;
    }

    return (
        <div className='app-shell'>
            <header className='mobile-bar'>
                <button type='button' popoverTarget='sidebar'>Menu</button>
                <span className='mobile-bar-name'>GoTutor.ai</span>
            </header>
            <Sidebar key={user.id} user={user} version={sidebarVersion} />
            <main className='app-main'>{outlet}</main>
        </div>
    );
}
