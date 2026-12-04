class InspectionRecommendation extends HTMLElement {
  connectedCallback() {
    const inline = this.hasAttribute('inline');
    const card = `
      <h2 id="inspection-${inline ? 'card' : 'drawer'}-title">Inspection Recommendation · Point 6</h2>
      <div class="inspection-officer">
        <img src="portal-tile-inspection-goyal.jpg" width="64" height="64" alt="">
        <div><strong>Shri Nagendra Goyal</strong>
          <small>Joint Commissioner (Personnel), KVS HQ, New Delhi</small></div>
      </div>
      <blockquote>“Technology initiative may be taken to further improve feedback mechanism through samagam portal and other LMS Systems available”</blockquote>
      <p class="inspection-source">PM SHRI Vidyalaya Inspection Report · Actionable Points Suggested by the Team · Point No. 6</p>`;
    if (inline) {
      this.innerHTML = `<section class="inspection-card" aria-labelledby="inspection-card-title">${card}</section>`;
      return;
    }
    this.innerHTML = `
      <button class="inspection-tab" type="button" aria-haspopup="dialog"><span aria-hidden="true">‹</span> Inspection Recommendation</button>
      <dialog class="inspection-drawer" aria-labelledby="inspection-drawer-title">
        <form method="dialog"><button type="submit" aria-label="Close inspection recommendation" autofocus>×</button></form>
        ${card}
      </dialog>`;
    const button = this.querySelector('.inspection-tab');
    const drawer = this.querySelector('dialog');
    button.addEventListener('click', () => drawer.showModal());
    drawer.addEventListener('click', event => {
      if (event.target === drawer) {
        const bounds = drawer.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) drawer.close();
      }
    });
  }
}

customElements.define('inspection-recommendation', InspectionRecommendation);
