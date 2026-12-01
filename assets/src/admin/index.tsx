import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-ext-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-ext-700.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-ext-400.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-ext-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-ext-600.css';

import { createRoot } from '@wordpress/element';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from './components/ToastContext';
import { Avatar } from './components/Avatar';
import { NetworkBadge } from './components/NetworkBadge';
import { Select } from './components/Select';
import { App } from './App';
import './style.css';

// Shared UI components for add-ons, so their account lists look like the
// app's (avatar with the same Instagram / Facebook badge). Set before the app
// mounts; add-on components read it when they render.
if ( window.wpFeednetic ) {
	window.wpFeednetic.components = { Avatar, NetworkBadge, Select };
}

const queryClient = new QueryClient( {
	defaultOptions: {
		queries: { staleTime: 30_000, retry: 1 },
	},
} );

// After the OAuth return, Instagram leaves "#_" and Facebook "#_=_" on the
// URL (carried through the redirects back to this page). Drop the fragment
// from the address bar without reloading; path and query stay as they are.
if ( window.location.hash === '#_' || window.location.hash === '#_=_' ) {
	window.history.replaceState(
		window.history.state,
		'',
		window.location.pathname + window.location.search
	);
}

const root = document.getElementById( 'feednetic-root' );
if ( root ) {
	createRoot( root ).render(
		<QueryClientProvider client={ queryClient }>
			<ToastProvider>
				<App />
			</ToastProvider>
		</QueryClientProvider>
	);
}
