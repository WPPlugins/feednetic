/**
 * Toolbar row at the top of a list card (Feeds, Posts): filters on the left,
 * search or extra controls on the right. It sits inside the card, above the
 * column headers, sharing the card's border. Below 640px of card width the
 * end slot wraps under the start slot at full width (container query).
 */
import { __ } from '@wordpress/i18n';
import { Search } from 'lucide-react';

interface ListToolbarProps {
	start?: React.ReactNode;
	end?: React.ReactNode;
	className?: string;
}

export function ListToolbar( {
	start,
	end,
	className = '',
}: ListToolbarProps ) {
	return (
		<div
			className={ `fn-list-toolbar${ className ? ' ' + className : '' }` }
		>
			{ start && <div className="fn-list-toolbar__start">{ start }</div> }
			{ end && <div className="fn-list-toolbar__end">{ end }</div> }
		</div>
	);
}

export interface FilterTab< T extends string > {
	id: T;
	label: string;
	count?: number;
}

interface FilterTabsProps< T extends string > {
	label: string;
	tabs: FilterTab< T >[];
	active: T;
	onChange: ( id: T ) => void;
}

/**
 * Status filter: a group of toggle buttons (aria-pressed), reachable with Tab.
 * @param root0
 * @param root0.label
 * @param root0.tabs
 * @param root0.active
 * @param root0.onChange
 */
export function FilterTabs< T extends string >( {
	label,
	tabs,
	active,
	onChange,
}: FilterTabsProps< T > ) {
	return (
		<div className="fn-filter-tabs" role="group" aria-label={ label }>
			{ tabs.map( ( tab ) => (
				<button
					key={ tab.id }
					type="button"
					className={ `fn-filter-tabs__tab${
						tab.id === active ? ' is-active' : ''
					}` }
					aria-pressed={ tab.id === active }
					onClick={ () => onChange( tab.id ) }
				>
					{ tab.label }
					{ tab.count !== undefined && (
						<span className="fn-filter-tabs__count">
							{ tab.count }
						</span>
					) }
				</button>
			) ) }
		</div>
	);
}

interface SearchFieldProps {
	value: string;
	onChange: ( value: string ) => void;
	placeholder: string;
	label?: string;
}

/**
 * Compact search input (32px, same height as the filter tabs).
 * @param root0
 * @param root0.value
 * @param root0.onChange
 * @param root0.placeholder
 * @param root0.label
 */
export function SearchField( {
	value,
	onChange,
	placeholder,
	label,
}: SearchFieldProps ) {
	return (
		<div className="fn-search">
			<Search size={ 14 } aria-hidden="true" />
			<input
				type="search"
				className="fn-search__input"
				placeholder={ placeholder }
				aria-label={ label ?? placeholder }
				value={ value }
				onChange={ ( e ) => onChange( e.target.value ) }
				onKeyDown={ ( e ) => {
					if ( e.key === 'Escape' && value !== '' ) {
						e.preventDefault();
						onChange( '' );
					}
				} }
			/>
		</div>
	);
}

/**
 * "No feeds match …" with a Clear button.
 * @param root0
 * @param root0.message
 * @param root0.onClear
 * @param root0.actionLabel
 */
export function NoMatches( {
	message,
	onClear,
	actionLabel,
}: {
	message: string;
	onClear: () => void;
	actionLabel?: string;
} ) {
	return (
		<div className="fn-list-no-match">
			<span>{ message }</span>
			<button
				type="button"
				className="fn-btn fn-btn--neutral fn-btn--sm"
				onClick={ onClear }
			>
				{ actionLabel ?? __( 'Clear', 'feednetic' ) }
			</button>
		</div>
	);
}
