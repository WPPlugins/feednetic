export interface TabItem {
	id: string;
	label: string;
}

interface TabsProps {
	tabs: TabItem[];
	active: string;
	onChange: ( id: string ) => void;
	children?: React.ReactNode;
}

export function Tabs( { tabs, active, onChange, children }: TabsProps ) {
	return (
		<div className="fn-tabs">
			<div className="fn-tabs__list" role="tablist">
				{ tabs.map( ( tab ) => (
					<button
						key={ tab.id }
						type="button"
						role="tab"
						id={ `fn-tab-${ tab.id }` }
						aria-selected={ tab.id === active }
						aria-controls={ `fn-tabpanel-${ tab.id }` }
						onClick={ () => onChange( tab.id ) }
						className={ `fn-tabs__tab${
							tab.id === active ? ' fn-tabs__tab--active' : ''
						}` }
					>
						{ tab.label }
					</button>
				) ) }
			</div>
			<div
				className="fn-tabs__content"
				role="tabpanel"
				id={ `fn-tabpanel-${ active }` }
				aria-labelledby={ `fn-tab-${ active }` }
			>
				{ children }
			</div>
		</div>
	);
}
