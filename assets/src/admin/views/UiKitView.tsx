import { useState } from '@wordpress/element';
import { Rss, Images } from 'lucide-react';
import {
	Button,
	IconButton,
	Pill,
	Banner,
	Card,
	Table,
	Avatar,
	MiniMosaic,
	SegmentedControl,
	Tabs,
	Stepper,
	Toggle,
	Checkbox,
	Slider,
	Select,
	KebabMenu,
	Modal,
	ConfirmDialog,
	Skeleton,
	EmptyState,
	Tooltip,
	NetworkBadge,
	useToast,
} from '../components';
import type { TabItem } from '../components';

const SECTION_STYLE = {
	marginBottom: 48,
};

const ROW_STYLE = {
	display: 'flex',
	flexWrap: 'wrap' as const,
	gap: 12,
	alignItems: 'center',
	marginBottom: 16,
};

function Section( {
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
} ) {
	return (
		<section style={ SECTION_STYLE }>
			<h2
				style={ {
					fontFamily: 'var(--fn-font-heading)',
					fontSize: 18,
					fontWeight: 600,
					color: 'var(--fn-text)',
					marginBottom: 16,
					borderBottom: '1px solid var(--fn-border)',
					paddingBottom: 8,
				} }
			>
				{ title }
			</h2>
			{ children }
		</section>
	);
}

export function UiKitView() {
	const { addToast } = useToast();
	const [ stepperVal, setStepperVal ] = useState( 12 );
	const [ toggleOn, setToggleOn ] = useState( true );
	const [ checkboxOn, setCheckboxOn ] = useState( false );
	const [ sliderVal, setSliderVal ] = useState( 8 );
	const [ segVal, setSegVal ] = useState< string >( 'grid' );
	const [ tabActive, setTabActive ] = useState( 'content' );
	const [ selectVal, setSelectVal ] = useState( '1h' );
	const [ modalOpen, setModalOpen ] = useState( false );
	const [ confirmOpen, setConfirmOpen ] = useState( false );

	const tabDefs: TabItem[] = [
		{ id: 'content', label: 'Content' },
		{ id: 'layout', label: 'Layout' },
		{ id: 'style', label: 'Style' },
	];

	const kebabItems = [
		{ label: 'Edit', onClick: () => addToast( 'Edit clicked', 'info' ) },
		{
			label: 'Duplicate',
			onClick: () => addToast( 'Duplicated', 'success' ),
		},
		{
			label: 'Delete',
			onClick: () => setConfirmOpen( true ),
			danger: true,
		},
	];

	return (
		<div className="fn-page" data-testid="ui-kit">
			<div className="fn-page-head">
				<div className="fn-page-head__row">
					<h1 className="fn-page-head__title">UI Kit</h1>
				</div>
				<p className="fn-page-head__subtitle">
					Component library — dev only. Not shown in production.
				</p>
			</div>

			{ /* Buttons */ }
			<Section title="Button">
				<div style={ ROW_STYLE }>
					<Button variant="primary">Primary</Button>
					<Button variant="primary" size="sm">
						Primary sm
					</Button>
					<Button variant="secondary">Secondary</Button>
					<Button variant="secondary" size="sm">
						Secondary sm
					</Button>
					<Button variant="ghost">Ghost</Button>
					<Button variant="ghost" size="sm">
						Ghost sm
					</Button>
					<Button variant="danger">Danger</Button>
				</div>
				<div style={ ROW_STYLE }>
					<Button variant="primary" disabled>
						Primary disabled
					</Button>
					<Button variant="secondary" disabled>
						Secondary disabled
					</Button>
				</div>
			</Section>

			{ /* IconButton */ }
			<Section title="IconButton">
				<div style={ ROW_STYLE }>
					<IconButton label="Feeds">
						<Rss size={ 16 } />
					</IconButton>
					<IconButton label="Posts" size="sm">
						<Images size={ 14 } />
					</IconButton>
				</div>
			</Section>

			{ /* Pills */ }
			<Section title="Pill">
				<div style={ ROW_STYLE }>
					<Pill variant="success">Active</Pill>
					<Pill variant="warning">Retrying</Pill>
					<Pill variant="danger">Disconnected</Pill>
					<Pill variant="neutral">Draft</Pill>
					<Pill variant="success">Published</Pill>
				</div>
			</Section>

			{ /* Banners */ }
			<Section title="Banner">
				<div
					style={ {
						display: 'flex',
						flexDirection: 'column',
						gap: 8,
					} }
				>
					<Banner
						variant="warning"
						action={
							<Button variant="ghost" size="sm">
								Retry
							</Button>
						}
					>
						5 images couldn&apos;t be processed.
					</Banner>
					<Banner
						variant="danger"
						action={
							<Button variant="primary" size="sm">
								Reconnect
							</Button>
						}
					>
						My Instagram is disconnected: access expired. Feeds
						using it stopped updating.
					</Banner>
				</div>
			</Section>

			{ /* Avatar */ }
			<Section title="Avatar">
				<div style={ ROW_STYLE }>
					<Avatar name="Alice Doe" size={ 40 } />
					<Avatar name="Alice Doe" size={ 40 } network="instagram" />
					<Avatar name="Bob Page" size={ 40 } network="facebook" />
					<Avatar name="Alice Doe" size={ 32 } />
					<Avatar name="Alice Doe" size={ 48 } />
				</div>
			</Section>

			{ /* Network icons */ }
			<Section title="NetworkBadge">
				<div style={ ROW_STYLE }>
					<NetworkBadge network="instagram" size={ 24 } />
					<NetworkBadge network="facebook" size={ 24 } />
				</div>
			</Section>

			{ /* MiniMosaic */ }
			<Section title="MiniMosaic">
				<div style={ ROW_STYLE }>
					<MiniMosaic
						thumbs={ [ null, null, null, null ] }
						size={ 40 }
						alt="Feed preview"
					/>
					<MiniMosaic
						thumbs={ [ null, null, null, null ] }
						size={ 32 }
						alt="Feed preview"
					/>
				</div>
			</Section>

			{ /* SegmentedControl */ }
			<Section title="SegmentedControl">
				<div style={ ROW_STYLE }>
					<SegmentedControl
						options={ [
							{ value: 'grid', label: 'Grid' },
							{ value: 'carousel', label: 'Carousel' },
						] }
						value={ segVal }
						onChange={ setSegVal }
					/>
					<SegmentedControl
						options={ [
							{ value: 'all', label: 'All' },
							{ value: 'visible', label: 'Visible' },
							{ value: 'hidden', label: 'Hidden' },
						] }
						value="visible"
						onChange={ () => undefined }
					/>
				</div>
			</Section>

			{ /* Tabs */ }
			<Section title="Tabs">
				<Tabs
					tabs={ tabDefs }
					active={ tabActive }
					onChange={ setTabActive }
				>
					<p
						style={ {
							color: 'var(--fn-text-muted)',
							fontSize: 14,
						} }
					>
						Active tab: <strong>{ tabActive }</strong>
					</p>
				</Tabs>
			</Section>

			{ /* Stepper */ }
			<Section title="Stepper">
				<div style={ ROW_STYLE }>
					<Stepper
						value={ stepperVal }
						onChange={ setStepperVal }
						min={ 1 }
						max={ 50 }
					/>
					<span
						style={ {
							fontSize: 13,
							color: 'var(--fn-text-muted)',
						} }
					>
						Value: { stepperVal }
					</span>
				</div>
			</Section>

			{ /* Toggle */ }
			<Section title="Toggle">
				<div
					style={ {
						display: 'flex',
						flexDirection: 'column',
						gap: 12,
					} }
				>
					<Toggle
						checked={ toggleOn }
						onChange={ setToggleOn }
						label="Load feeds after the page"
						hint="Use if a caching plugin keeps showing old posts."
					/>
					<Toggle
						checked={ false }
						onChange={ () => undefined }
						label="Disabled — off"
					/>
				</div>
			</Section>

			{ /* Checkbox */ }
			<Section title="Checkbox">
				<div style={ ROW_STYLE }>
					<Checkbox
						checked={ checkboxOn }
						onChange={ setCheckboxOn }
						label="Show follower count"
					/>
					<Checkbox
						checked={ true }
						onChange={ () => undefined }
						label="Show bio (checked)"
					/>
				</div>
			</Section>

			{ /* Slider */ }
			<Section title="Slider">
				<div
					style={ {
						maxWidth: 320,
						display: 'flex',
						flexDirection: 'column',
						gap: 16,
					} }
				>
					<Slider
						value={ sliderVal }
						onChange={ setSliderVal }
						min={ 0 }
						max={ 32 }
						unit="px"
					/>
					<Slider
						value={ 6 }
						onChange={ () => undefined }
						min={ 0 }
						max={ 24 }
						unit="px"
					/>
				</div>
			</Section>

			{ /* Select */ }
			<Section title="Select">
				<div style={ ROW_STYLE }>
					<Select
						options={ [
							{ value: '30m', label: '30 minutes' },
							{ value: '1h', label: '1 hour' },
							{ value: '3h', label: '3 hours' },
							{ value: '6h', label: '6 hours' },
						] }
						value={ selectVal }
						onChange={ setSelectVal }
					/>
				</div>
			</Section>

			{ /* KebabMenu */ }
			<Section title="KebabMenu">
				<div style={ ROW_STYLE }>
					<KebabMenu items={ kebabItems } />
				</div>
			</Section>

			{ /* Tooltip */ }
			<Section title="Tooltip">
				<div style={ ROW_STYLE }>
					<Tooltip content="Last synced 3 min ago">
						<span
							style={ {
								textDecoration: 'underline dotted',
								cursor: 'default',
							} }
						>
							Hover me
						</span>
					</Tooltip>
				</div>
			</Section>

			{ /* Skeleton */ }
			<Section title="Skeleton">
				<div
					style={ {
						display: 'flex',
						flexDirection: 'column',
						gap: 8,
						maxWidth: 400,
					} }
				>
					<Skeleton height={ 16 } width="60%" />
					<Skeleton height={ 16 } width="80%" />
					<Skeleton height={ 16 } width="40%" />
					<Skeleton height={ 80 } radius={ 12 } />
				</div>
			</Section>

			{ /* EmptyState */ }
			<Section title="EmptyState">
				<EmptyState
					icon={ <Rss size={ 24 } /> }
					title="No feeds yet"
					description="Create your first feed to display posts from your connected accounts."
					action={ <Button variant="primary">Create feed</Button> }
				/>
			</Section>

			{ /* Table */ }
			<Section title="Table">
				<Table
					columns={ [
						{ key: 'account', label: 'Account' },
						{ key: 'posts', label: 'Posts', width: '80px' },
						{ key: 'status', label: 'Status', width: '120px' },
					] }
				>
					<tr>
						<td>My Instagram</td>
						<td>246</td>
						<td>
							<Pill variant="success">Active</Pill>
						</td>
					</tr>
					<tr>
						<td>My Facebook Page</td>
						<td>88</td>
						<td>
							<Pill variant="danger">Disconnected</Pill>
						</td>
					</tr>
				</Table>
			</Section>

			{ /* Card */ }
			<Section title="Card">
				<div style={ { maxWidth: 400 } }>
					<Card>
						<p
							style={ {
								margin: 0,
								color: 'var(--fn-text-muted)',
							} }
						>
							Card with padding
						</p>
					</Card>
				</div>
			</Section>

			{ /* Modal */ }
			<Section title="Modal + ConfirmDialog">
				<div style={ ROW_STYLE }>
					<Button
						variant="secondary"
						onClick={ () => setModalOpen( true ) }
					>
						Open modal
					</Button>
					<Button
						variant="danger"
						onClick={ () => setConfirmOpen( true ) }
					>
						Open confirm
					</Button>
				</div>
				<Modal
					open={ modalOpen }
					title="Connect an account"
					onClose={ () => setModalOpen( false ) }
					footer={
						<>
							<Button
								variant="ghost"
								onClick={ () => setModalOpen( false ) }
							>
								Cancel
							</Button>
							<Button
								variant="primary"
								onClick={ () => {
									addToast( 'Connected!', 'success' );
									setModalOpen( false );
								} }
							>
								Connect
							</Button>
						</>
					}
				>
					<p
						style={ {
							margin: 0,
							color: 'var(--fn-text-muted)',
							fontSize: 14,
						} }
					>
						Modal body content goes here. Press Esc or click outside
						to close.
					</p>
				</Modal>
				<ConfirmDialog
					open={ confirmOpen }
					title="Delete feed?"
					message="This feed is on the Home page. That page will show nothing."
					confirmLabel="Delete feed"
					onConfirm={ () => {
						addToast( 'Feed deleted', 'success' );
						setConfirmOpen( false );
					} }
					onCancel={ () => setConfirmOpen( false ) }
				/>
			</Section>

			{ /* Toast */ }
			<Section title="Toast">
				<div style={ ROW_STYLE }>
					<Button
						variant="secondary"
						size="sm"
						onClick={ () =>
							addToast( 'Account connected', 'success' )
						}
					>
						Success toast
					</Button>
					<Button
						variant="secondary"
						size="sm"
						onClick={ () =>
							addToast( 'Something went wrong', 'error' )
						}
					>
						Error toast
					</Button>
					<Button
						variant="secondary"
						size="sm"
						onClick={ () => addToast( 'Shortcode copied', 'info' ) }
					>
						Info toast
					</Button>
				</div>
			</Section>
		</div>
	);
}
