import { __ } from '@wordpress/i18n';

const TABS = [
	{ view: 'dashboard', label: __( 'Dashboard', 'feednetic' ) },
	{ view: 'feeds', label: __( 'Feeds', 'feednetic' ) },
	{ view: 'accounts', label: __( 'Connected Accounts', 'feednetic' ) },
	{ view: 'posts', label: __( 'Posts', 'feednetic' ) },
	{ view: 'settings', label: __( 'Settings', 'feednetic' ) },
];

interface TabBarProps {
	currentView: string;
	onNav: ( view: string ) => void;
}

export function TabBar( { currentView, onNav }: TabBarProps ) {
	return (
		<nav
			className="fn-tabbar"
			aria-label={ __( 'Feednetic navigation', 'feednetic' ) }
		>
			<div className="fn-tabbar__inner">
				{ TABS.map( ( { view, label } ) => {
					const isActive =
						currentView === view ||
						( view === 'feeds' && currentView === 'feed' );
					return (
						<button
							key={ view }
							type="button"
							className={ `fn-tab${
								isActive ? ' fn-tab--active' : ''
							}` }
							onClick={ () => onNav( view ) }
							aria-current={ isActive ? 'page' : undefined }
						>
							{ label }
						</button>
					);
				} ) }
			</div>
		</nav>
	);
}
