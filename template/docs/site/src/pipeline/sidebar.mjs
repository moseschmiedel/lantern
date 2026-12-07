/** Sidebar helpers for `docs.config.mjs`. */

/** A group's first entry: the sidebar renders it as the group's linked label. */
export const overview = (slug) => ({ slug, attrs: { 'data-group-overview': '' } });

/** A group whose label opens `directory`'s overview page and lists the rest. */
export const section = (label, directory, items) => ({
  label,
  items: [overview(directory), ...(items || [{ autogenerate: { directory } }])],
});

/** The generated API reference as one collapsed group. */
export const apiSection = (label = 'API', route = 'api') => ({
  label,
  items: [overview(route), { autogenerate: { directory: route, collapsed: true } }],
});
