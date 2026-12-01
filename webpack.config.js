const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );
const path = require( 'path' );
const CopyPlugin = require( 'copy-webpack-plugin' );

// The default @wordpress/scripts CopyPlugin looks in `src/` for block.json.
// Our source root is `assets/src/`, so we add an explicit copy rule.
const blockJsonPlugin = new CopyPlugin( {
	patterns: [
		{
			from: 'assets/src/**/block.json',
			to: '[name][ext]',
		},
	],
} );

module.exports = {
	...defaultConfig,
	entry: {
		admin: path.resolve( __dirname, 'assets/src/admin/index.tsx' ),
		frontend: path.resolve( __dirname, 'assets/src/frontend/index.ts' ),
		block: path.resolve( __dirname, 'assets/src/block/index.tsx' ),
	},
	plugins: [ ...( defaultConfig.plugins || [] ), blockJsonPlugin ],
};
