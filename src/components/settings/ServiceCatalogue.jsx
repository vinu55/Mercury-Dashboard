
import React from 'react';
import { Settings, X, Plus } from 'lucide-react';

export default function ServiceCatalogue({
  catalog,
  isAdmin,
  serviceTabs,
  serviceIcon,
  newService,
  setNewService,
  saveCatalog,
  notify,
}) {
  return (
    <section className="panel catalog-settings">
      <div className="settings-page-title">
        <span><Settings size={18} /></span>
        <div>
          <h2>Service catalogue</h2>
          <p>Add or remove the services and items shown in each division.</p>
        </div>
      </div>

      {!isAdmin && (
        <div className="readonly-note">
          Administrator access is required to edit the catalogue.
        </div>
      )}

      {Object.keys(catalog).map((division) => (
        <article className="catalog-group" key={division}>
          <div className="catalog-group-heading">
            <span style={{ color: catalog[division].color }}>
              {serviceIcon(catalog[division].icon, 19)}
            </span>
            <h3>{division}</h3>
          </div>

          {serviceTabs.map((tab) => (
            <div className="catalog-row" key={`${division}-${tab}`}>
              <div className="catalog-row-title">
                <b>{tab}</b>
                <span>{(catalog[division][tab] || []).length} items</span>
              </div>

              <div className="catalog-items">
                {(catalog[division][tab] || []).map((item, index) => (
                  <span className="catalog-chip" key={`${item}-${index}`}>
                    {item}

                    {isAdmin && (
                      <button
                        aria-label={`Remove ${item}`}
                        onClick={() => {
                          const next = {
                            ...catalog,
                            [division]: {
                              ...catalog[division],
                              [tab]: catalog[division][tab].filter(
                                (_, i) => i !== index
                              ),
                            },
                          };

                          saveCatalog(next);
                          notify(`${item} removed from ${division}.`);
                        }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {isAdmin && (
                <form
                  className="catalog-add"
                  onSubmit={(event) => {
                    event.preventDefault();

                    const value = newService.trim();
                    if (!value) return;

                    const next = {
                      ...catalog,
                      [division]: {
                        ...catalog[division],
                       [tab]: [...(catalog[division][tab] || []), value],
                      },
                    };

                    saveCatalog(next);
                    setNewService('');
                    notify(`${value} added to ${division}.`);
                  }}
                >
                  <input
                    value={newService}
                    onChange={(event) => setNewService(event.target.value)}
                    placeholder={`Add a ${tab.toLowerCase()} item`}
                  />

                  <button className="button button-secondary" type="submit">
                    <Plus size={14} /> Add
                  </button>
                </form>
              )}
            </div>
          ))}
        </article>
      ))}
    </section>
  );
}
