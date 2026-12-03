import {
  Bell,
  BarChart3,
  Calendar,
  Check,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Egg,
  Home,
  ImagePlus,
  Info,
  List,
  Minus,
  Pencil,
  Plus,
  Receipt,
  Settings,
  Share,
  Sun,
  Trash2,
  User,
  X,
  type LucideIcon,
} from "lucide-react-native";

const icons = {
  today: Sun,
  trends: BarChart3,
  history: List,
  plus: Plus,
  minus: Minus,
  bell: Bell,
  chevronDown: ChevronDown,
  chevronRight: ChevronRight,
  check: Check,
  flock: Home,
  settings: Settings,
  receipt: Receipt,
  close: X,
  info: Info,
  trash: Trash2,
  calendar: Calendar,
  user: User,
  egg: Egg,
  back: ChevronLeft,
  share: Share,
  edit: Pencil,
  image: ImagePlus,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

type IconProps = {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
};

/** Decorative stroke icon. Put the accessibility label on the control that wraps it. */
export function Icon({ name, size = 20, color, strokeWidth = 2 }: IconProps) {
  const Glyph = icons[name];
  return (
    <Glyph
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      accessible={false}
    />
  );
}
