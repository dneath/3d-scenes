// Backdrop gradient on the kit's GradientControl: shape, angle, and stops on
// one track. Stops have no opacity here, so the kit's per-stop opacity field
// is hidden (see app.css) rather than offered and ignored.
import { GradientControl, type GradientStop as KitStop, type GradientType } from '../../toolcraft/ui';
import { useStore } from '../../state/store';
import { num, str } from '../../state/params';
import type { GradientStop } from '../../lib/color';
import { Row } from '../Section';

const SHAPES: GradientType[] = ['linear', 'radial', 'angular', 'diamond'];

const toKit = (stops: GradientStop[]): KitStop[] => stops.map((s) => ({ color: s.color, position: `${Math.round(s.pos * 100)}%` }));

const fromKit = (stops: readonly KitStop[]): GradientStop[] =>
  stops.map((s) => ({ color: s.color.toLowerCase(), pos: Math.min(1, Math.max(0, (Number.parseFloat(s.position) || 0) / 100)) }));

/** Store angles in −180…180 like the Angle slider, whatever the kit hands back. */
const wrapAngle = (a: number) => {
  const w = ((((a + 180) % 360) + 360) % 360) - 180;
  return w === -180 ? 180 : w;
};

export function GradientEditor() {
  const stops = useStore((s) => s.doc.stops);
  const background = useStore((s) => s.doc.background);
  const edit = useStore((s) => s.edit);
  const shape = str(background, 'gradType', 'linear') as GradientType;
  return (
    <Row>
      <div data-seedform-gradient="">
        <GradientControl
          name="Gradient"
          gradientType={SHAPES.includes(shape) ? shape : 'linear'}
          angle={num(background, 'angle', 180)}
          stops={toKit(stops)}
          onValueChange={({ angle, gradientType, stops: next }) =>
            edit((d) => ({
              ...d,
              stops: next.length >= 2 ? fromKit(next) : d.stops,
              background: { ...d.background, gradType: gradientType, angle: wrapAngle(angle) },
            }))
          }
        />
      </div>
    </Row>
  );
}
