export function latestOnly(load) {
  let sequence = 0;
  return {
    async run(input) {
      const current = ++sequence;
      try {
        const data = await load(input);
        return current === sequence ? {current: true, data} : {current: false};
      } catch (error) {
        if (current !== sequence) return {current: false};
        throw error;
      }
    },
    invalidate() {
      sequence++;
    },
  };
}
