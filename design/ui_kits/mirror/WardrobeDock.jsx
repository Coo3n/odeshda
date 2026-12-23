// Wardrobe dock. Along the lower edge it carries the Add clothes anchor, the rail, quiet filters above and the
// Live movement trigger beneath. On short landscape screens (layout "side") it turns into a narrow column on the right.
function WardrobeDock({ layout, garments, equipped, filter, onFilter, onToggle, onRemove, onAddFiles, live, onToggleLive }) {
  const { Dock, GarmentRail, GarmentTile, FilterTabs, Button, IconButton, Icon } = window.SupergeilDesignSystem_a3156e;
  const input = React.useRef(null);
  const side = layout === 'side';
  const orientation = side ? 'vertical' : 'horizontal';
  const shown = filter === 'all' || side ? garments : garments.filter(g => g.category === filter);
  return (
    <div className="kit-wardrobe">
      <Dock
        orientation={orientation}
        header={!side && garments.length > 1 ? <FilterTabs options={window.SG_FILTERS} value={filter} onChange={onFilter} /> : null}
        footer={side ? <IconButton icon="video" label="Live movement" size="sm" variant={live ? 'solid' : 'ghost'} aria-pressed={live} onClick={onToggleLive} /> : null}
      >
        <button type="button" className="kit-add" aria-label="Add clothes" onClick={() => input.current.click()}>
          <span className="kit-add__ring"><Icon name="plus" size={18} /></span>
          {side ? null : <span>Add clothes</span>}
        </button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => { onAddFiles(Array.from(e.target.files)); e.target.value = ''; }} />
        <span className="sg-dock__divider" />
        <GarmentRail orientation={orientation} emptyLabel={garments.length ? 'Nothing in this one yet' : 'Nothing here yet. Add some clothes.'}>
          {shown.map(g => (
            <GarmentTile
              key={g.id} name={g.name} src={g.src} swatch={g.color} state={g.status}
              equipped={equipped[g.category] === g.id} onToggle={() => onToggle(g)} onRemove={() => onRemove(g)}
            />
          ))}
        </GarmentRail>
      </Dock>
      {side ? null : <Button variant="quiet" size="sm" icon="video" aria-pressed={live} onClick={onToggleLive}>Live movement</Button>}
    </div>
  );
}

Object.assign(window, { WardrobeDock });
