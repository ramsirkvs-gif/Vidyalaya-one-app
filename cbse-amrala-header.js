class AmralaProjectHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <img class="amrala-team" src="portal-tile-amrala-team.jpg" width="800" height="267"
        alt="PM SHRI Kendriya Vidyalaya No. 1, Itanagar leadership team" loading="lazy" decoding="async">`;
  }
}

customElements.define('amrala-project-header', AmralaProjectHeader);
