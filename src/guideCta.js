customElements.define(
  "guide-cta",
  class extends HTMLElement {
    connectedCallback() {
      this.innerHTML = `
      <section class="article-cta" aria-labelledby="guide-cta-title">
        <h2 id="guide-cta-title">Are you a founder looking for your next growth strategy?</h2>
        <div class="booking-frame">
          <iframe
            src="https://cal.com/alin-ferenczi/discovery-call?embed=true"
            title="Book a discovery call with Alan (Alin) D. Ferenczi"
            loading="lazy"
            allow="payment"
          ></iframe>
        </div>
      </section>
    `;
    }
  },
);
